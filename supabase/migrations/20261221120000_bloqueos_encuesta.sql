-- Bloques que el ayudante bloquea en su encuesta (B02).
--
-- El ayudante marca los bloques en que no puede hacer ayudantía y los
-- alumnos no pueden votar por ellos. Los votos que ya existían en un bloque
-- que se bloquea no se borran: dejan de contar mientras esté bloqueado y
-- vuelven a contar si se desbloquea.

create table public.encuesta_bloqueo (
  id_encuesta uuid not null references public.encuesta (id_encuesta) on delete cascade,
  id_bloque uuid not null references public.bloque (id_bloque) on delete cascade,
  primary key (id_encuesta, id_bloque)
);

create index on public.encuesta_bloqueo (id_bloque);

-- El bloque debe pertenecer a la planilla de la encuesta (misma regla que
-- respuesta_bloque).
create trigger encuesta_bloqueo_valido
before insert or update of id_bloque, id_encuesta on public.encuesta_bloqueo
for each row execute function public.validar_bloque_respuesta();

-- ---------------------------------------------------------------------------
-- Acciones de los alumnos
-- ---------------------------------------------------------------------------

-- Igual que en B01, más la lista de bloques bloqueados. La respuesta del
-- alumno incluye todos sus votos, también los de bloques bloqueados: la
-- página los muestra como bloqueados.
create or replace function public.ver_encuesta(p_codigo text, p_token uuid default null)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'nombre', e.nombre,
    'abierta', e.abierta,
    'bloques', (
      select coalesce(
        jsonb_agg(
          jsonb_build_object(
            'id', b.id_bloque,
            'dia', b.dia,
            'hora_inicio', b.hora_inicio,
            'hora_termino', b.hora_termino,
            'etiqueta', b.etiqueta
          )
          order by b.dia, b.hora_inicio
        ),
        '[]'::jsonb
      )
      from public.bloque b
      where b.id_planilla = e.id_planilla
    ),
    'bloqueados', (
      select coalesce(jsonb_agg(eb.id_bloque), '[]'::jsonb)
      from public.encuesta_bloqueo eb
      where eb.id_encuesta = e.id_encuesta
    ),
    'respuesta', (
      select jsonb_build_object(
        'nombre', r.nombre,
        'respondida_en', r.respondida_en,
        'bloques', coalesce(
          (select jsonb_agg(rb.id_bloque)
           from public.respuesta_bloque rb
           where rb.id_respuesta = r.id_respuesta),
          '[]'::jsonb
        )
      )
      from public.respuesta r
      where r.id_encuesta = e.id_encuesta
        and p_token is not null
        and r.token = p_token
    )
  )
  from public.encuesta e
  where e.codigo = upper(trim(p_codigo));
$$;

-- Igual que en B01, pero rechaza votos en bloques bloqueados y, al editar,
-- conserva los votos que el alumno ya tenía en bloques que después se
-- bloquearon (la página no los envía porque no se pueden marcar).
create or replace function public.responder_encuesta(
  p_codigo text,
  p_token uuid,
  p_nombre text,
  p_bloques uuid[]
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_encuesta uuid;
  v_planilla uuid;
  v_abierta boolean;
  v_nombre text := regexp_replace(trim(coalesce(p_nombre, '')), '\s+', ' ', 'g');
  v_bloques uuid[] := coalesce(p_bloques, '{}');
  v_respuesta uuid;
  v_token uuid;
begin
  -- Bloquea la encuesta: así dos respuestas a la vez no pasan juntas el
  -- máximo de respuestas.
  select id_encuesta, id_planilla, abierta
  into v_encuesta, v_planilla, v_abierta
  from public.encuesta
  where codigo = upper(trim(p_codigo))
  for update;

  if v_encuesta is null then
    raise exception 'Encuesta no encontrada';
  end if;
  if not v_abierta then
    raise exception 'La encuesta está cerrada';
  end if;
  if length(v_nombre) not between 1 and 60 then
    raise exception 'Nombre no válido';
  end if;
  if cardinality(v_bloques) > 200 then
    raise exception 'Demasiados bloques';
  end if;
  if exists (
    select 1 from unnest(v_bloques) as x(id)
    where not exists (
      select 1 from public.bloque
      where id_bloque = x.id and id_planilla = v_planilla
    )
  ) then
    raise exception 'Bloque no válido';
  end if;
  if exists (
    select 1 from public.encuesta_bloqueo
    where id_encuesta = v_encuesta and id_bloque = any (v_bloques)
  ) then
    raise exception 'Bloque bloqueado';
  end if;

  if p_token is not null then
    select id_respuesta into v_respuesta
    from public.respuesta
    where id_encuesta = v_encuesta and token = p_token;
  end if;

  if v_respuesta is null then
    if (select count(*) from public.respuesta where id_encuesta = v_encuesta)
       >= public.maximo_respuestas() then
      raise exception 'La encuesta alcanzó el máximo de respuestas';
    end if;
    insert into public.respuesta (id_encuesta, nombre)
    values (v_encuesta, v_nombre)
    returning id_respuesta, token into v_respuesta, v_token;
  else
    update public.respuesta
    set nombre = v_nombre, respondida_en = now()
    where id_respuesta = v_respuesta
    returning token into v_token;

    delete from public.respuesta_bloque rb
    where rb.id_respuesta = v_respuesta
      and rb.id_bloque <> all (v_bloques)
      and not exists (
        select 1 from public.encuesta_bloqueo eb
        where eb.id_encuesta = v_encuesta and eb.id_bloque = rb.id_bloque
      );
  end if;

  insert into public.respuesta_bloque (id_respuesta, id_bloque, id_encuesta)
  select distinct v_respuesta, x.id, v_encuesta
  from unnest(v_bloques) as x(id)
  on conflict do nothing;

  return v_token;
end;
$$;

-- ---------------------------------------------------------------------------
-- Permisos y RLS: solo el dueño de la encuesta bloquea y desbloquea
-- ---------------------------------------------------------------------------

revoke all on public.encuesta_bloqueo from anon;
revoke update on public.encuesta_bloqueo from authenticated;

alter table public.encuesta_bloqueo enable row level security;

create policy "encuesta_bloqueo: ver los de mis encuestas" on public.encuesta_bloqueo
for select to authenticated
using (public.es_mi_encuesta(id_encuesta));

create policy "encuesta_bloqueo: bloquear en mis encuestas" on public.encuesta_bloqueo
for insert to authenticated
with check (public.es_mi_encuesta(id_encuesta));

create policy "encuesta_bloqueo: desbloquear en mis encuestas" on public.encuesta_bloqueo
for delete to authenticated
using (public.es_mi_encuesta(id_encuesta));
