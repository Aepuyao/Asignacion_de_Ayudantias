-- Encuestas de disponibilidad para alumnos sin cuenta (B01).
--
-- Un ayudante (con sesión) crea una encuesta sobre una planilla de bloques y
-- comparte el enlace /encuesta/CODIGO. Los alumnos responden sin cuenta: su
-- navegador guarda el token de su respuesta para poder editarla después.
-- Los alumnos (rol anon) no tocan las tablas: todo pasa por las funciones
-- ver_encuesta, responder_encuesta y borrar_respuesta_encuesta, que validan
-- el código, el token y que la encuesta esté abierta.

-- ---------------------------------------------------------------------------
-- Códigos únicos entre asignaciones y encuestas
-- ---------------------------------------------------------------------------

-- Un código que no usa ninguna asignación ni encuesta. Security definer: RLS
-- esconde las asignaciones y encuestas ajenas, y hay que revisarlas todas.
create function public.codigo_libre()
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_codigo text;
begin
  loop
    v_codigo := public.generar_codigo();
    exit when not exists (select 1 from public.asignacion where codigo = v_codigo)
      and not exists (select 1 from public.encuesta where codigo = v_codigo);
  end loop;
  return v_codigo;
end;
$$;

-- ---------------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------------

-- Encuesta de disponibilidad. id_usuario es su dueño (el ayudante).
create table public.encuesta (
  id_encuesta uuid primary key default gen_random_uuid(),
  id_usuario uuid not null references public.usuario (id_usuario) on delete cascade,
  id_planilla uuid not null references public.planilla (id_planilla),
  nombre text not null check (length(trim(nombre)) between 1 and 100),
  codigo text not null unique,
  abierta boolean not null default true,
  creada_en timestamptz not null default now()
);

-- La función se refiere a encuesta, así que el valor por defecto va después
-- de crear la tabla.
alter table public.encuesta alter column codigo set default public.codigo_libre();
alter table public.asignacion alter column codigo set default public.codigo_libre();

-- Respuesta de un alumno. El token identifica a quien la creó: solo se
-- entrega a ese navegador y nunca se muestra al dueño de la encuesta.
create table public.respuesta (
  id_respuesta uuid primary key default gen_random_uuid(),
  id_encuesta uuid not null references public.encuesta (id_encuesta) on delete cascade,
  nombre text not null check (length(trim(nombre)) between 1 and 60),
  token uuid not null unique default gen_random_uuid(),
  respondida_en timestamptz not null default now(),
  unique (id_respuesta, id_encuesta)
);

-- Bloques que marcó cada alumno. id_encuesta se repite para filtrar por
-- encuesta sin pasar por respuesta (políticas y, más adelante, tiempo real).
create table public.respuesta_bloque (
  id_respuesta uuid not null,
  id_bloque uuid not null references public.bloque (id_bloque) on delete cascade,
  id_encuesta uuid not null,
  primary key (id_respuesta, id_bloque),
  foreign key (id_respuesta, id_encuesta)
    references public.respuesta (id_respuesta, id_encuesta) on delete cascade
);

create index on public.encuesta (id_usuario);
create index on public.encuesta (id_planilla);
create index on public.respuesta (id_encuesta);
create index on public.respuesta_bloque (id_bloque);
create index on public.respuesta_bloque (id_encuesta);

-- ---------------------------------------------------------------------------
-- Reglas
-- ---------------------------------------------------------------------------

-- El bloque debe pertenecer a la planilla de la encuesta.
create function public.validar_bloque_respuesta()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1
    from public.bloque b
    join public.encuesta e on e.id_planilla = b.id_planilla
    where b.id_bloque = new.id_bloque
      and e.id_encuesta = new.id_encuesta
  ) then
    raise exception 'El bloque no pertenece a la planilla de la encuesta';
  end if;
  return new;
end;
$$;

create trigger respuesta_bloque_valido
before insert or update of id_bloque, id_encuesta on public.respuesta_bloque
for each row execute function public.validar_bloque_respuesta();

-- Una encuesta con respuestas no puede cambiar de planilla.
create function public.impedir_cambio_planilla_encuesta()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.id_planilla is distinct from old.id_planilla
     and exists (select 1 from public.respuesta where id_encuesta = old.id_encuesta) then
    raise exception 'La encuesta ya tiene respuestas; no puede cambiar de planilla';
  end if;
  return new;
end;
$$;

create trigger encuesta_planilla_fija
before update of id_planilla on public.encuesta
for each row execute function public.impedir_cambio_planilla_encuesta();

-- ---------------------------------------------------------------------------
-- Funciones auxiliares para las políticas
-- ---------------------------------------------------------------------------

create function public.es_mi_encuesta(p_encuesta uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.encuesta
    where id_encuesta = p_encuesta and id_usuario = (select auth.uid())
  );
$$;

-- ---------------------------------------------------------------------------
-- Acciones de los alumnos (sin cuenta)
-- ---------------------------------------------------------------------------

-- Máximo de respuestas por encuesta, para limitar el abuso del enlace público.
create function public.maximo_respuestas()
returns integer
language sql
immutable
set search_path = ''
as $$
  select 300;
$$;

-- Datos de la encuesta para el alumno: nombre, estado, bloques de la planilla
-- y, si el token corresponde a una respuesta suya, esa respuesta. Nunca
-- incluye respuestas de otros alumnos. Null si el código no existe.
create function public.ver_encuesta(p_codigo text, p_token uuid default null)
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

-- Crea o reemplaza la respuesta del alumno. Si el token corresponde a una
-- respuesta de esta encuesta, la actualiza; si no (no tenía o el dueño la
-- borró), crea una nueva. Devuelve el token de la respuesta.
create function public.responder_encuesta(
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

    delete from public.respuesta_bloque
    where id_respuesta = v_respuesta
      and id_bloque <> all (v_bloques);
  end if;

  insert into public.respuesta_bloque (id_respuesta, id_bloque, id_encuesta)
  select distinct v_respuesta, x.id, v_encuesta
  from unnest(v_bloques) as x(id)
  on conflict do nothing;

  return v_token;
end;
$$;

-- El alumno borra su respuesta. Solo mientras la encuesta está abierta.
create function public.borrar_respuesta_encuesta(p_codigo text, p_token uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_encuesta uuid;
  v_abierta boolean;
begin
  select id_encuesta, abierta into v_encuesta, v_abierta
  from public.encuesta
  where codigo = upper(trim(p_codigo));

  if v_encuesta is null then
    raise exception 'Encuesta no encontrada';
  end if;
  if not v_abierta then
    raise exception 'La encuesta está cerrada';
  end if;

  delete from public.respuesta
  where id_encuesta = v_encuesta and token = p_token;
end;
$$;

-- ---------------------------------------------------------------------------
-- Permisos de las funciones
-- ---------------------------------------------------------------------------

revoke execute on function
  public.codigo_libre(),
  public.es_mi_encuesta(uuid),
  public.maximo_respuestas(),
  public.ver_encuesta(text, uuid),
  public.responder_encuesta(text, uuid, text, uuid[]),
  public.borrar_respuesta_encuesta(text, uuid)
from public;

-- codigo_libre es el valor por defecto de los códigos: lo ejecuta quien crea
-- la asignación o la encuesta.
grant execute on function
  public.codigo_libre(),
  public.es_mi_encuesta(uuid),
  public.maximo_respuestas()
to authenticated;

-- Las acciones de los alumnos se usan con y sin sesión.
grant execute on function
  public.maximo_respuestas(),
  public.ver_encuesta(text, uuid),
  public.responder_encuesta(text, uuid, text, uuid[]),
  public.borrar_respuesta_encuesta(text, uuid)
to anon, authenticated;

revoke execute on function
  public.validar_bloque_respuesta(),
  public.impedir_cambio_planilla_encuesta()
from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Permisos por tabla
-- ---------------------------------------------------------------------------

revoke all on public.encuesta, public.respuesta, public.respuesta_bloque from anon;

-- El dueño crea la encuesta y solo cambia su nombre y si está abierta.
revoke insert, update on public.encuesta from authenticated;
grant insert (id_usuario, id_planilla, nombre) on public.encuesta to authenticated;
grant update (nombre, abierta) on public.encuesta to authenticated;

-- Las respuestas solo se crean y cambian con responder_encuesta. El dueño
-- las lee sin el token (así no puede hacerse pasar por un alumno) y las borra.
revoke all on public.respuesta, public.respuesta_bloque from authenticated;
grant select (id_respuesta, id_encuesta, nombre, respondida_en) on public.respuesta to authenticated;
grant delete on public.respuesta to authenticated;
grant select on public.respuesta_bloque to authenticated;

-- ---------------------------------------------------------------------------
-- Seguridad a nivel de fila (RLS)
-- ---------------------------------------------------------------------------

alter table public.encuesta enable row level security;
alter table public.respuesta enable row level security;
alter table public.respuesta_bloque enable row level security;

create policy "encuesta: ver las propias" on public.encuesta
for select to authenticated
using (id_usuario = (select auth.uid()));

create policy "encuesta: crear" on public.encuesta
for insert to authenticated
with check (
  id_usuario = (select auth.uid()) and public.puede_ver_planilla(id_planilla)
);

create policy "encuesta: editar las propias" on public.encuesta
for update to authenticated
using (id_usuario = (select auth.uid()))
with check (id_usuario = (select auth.uid()));

create policy "encuesta: borrar las propias" on public.encuesta
for delete to authenticated
using (id_usuario = (select auth.uid()));

create policy "respuesta: ver las de mis encuestas" on public.respuesta
for select to authenticated
using (public.es_mi_encuesta(id_encuesta));

create policy "respuesta: borrar las de mis encuestas" on public.respuesta
for delete to authenticated
using (public.es_mi_encuesta(id_encuesta));

create policy "respuesta_bloque: ver los de mis encuestas" on public.respuesta_bloque
for select to authenticated
using (public.es_mi_encuesta(id_encuesta));
