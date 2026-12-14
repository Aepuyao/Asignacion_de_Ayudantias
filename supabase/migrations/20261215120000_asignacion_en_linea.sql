-- Asignación en línea (T21).
--
-- Cada vez que un participante cambia su disponibilidad, la aplicación vuelve
-- a calcular la asignación automática a partir de la anterior (gana quien
-- llega primero) y la guarda. El participante no puede leer la disponibilidad
-- de los demás ni escribir resultados, así que se hace con dos funciones:
--
-- - entrada_en_linea entrega los datos que necesita el algoritmo, con ids y
--   sin nombres.
-- - guardar_en_linea reemplaza los resultados automáticos si nadie los cambió
--   mientras tanto (versión) y revisa que el resultado sea válido, porque
--   cualquiera que participe puede llamarla directamente.

-- Aumenta con cada cambio en resultado. Si cambió entre leer y guardar, el
-- cálculo se repite con los datos nuevos.
alter table public.asignacion
  add column version_resultados bigint not null default 0;

create function public.subir_version_resultados_nuevos()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.asignacion
  set version_resultados = version_resultados + 1
  where id_asignacion in (select distinct id_asignacion from nuevos);
  return null;
end;
$$;

create function public.subir_version_resultados_borrados()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.asignacion
  set version_resultados = version_resultados + 1
  where id_asignacion in (select distinct id_asignacion from borrados);
  return null;
end;
$$;

create trigger resultado_version_insertar
after insert on public.resultado
referencing new table as nuevos
for each statement execute function public.subir_version_resultados_nuevos();

create trigger resultado_version_editar
after update on public.resultado
referencing new table as nuevos
for each statement execute function public.subir_version_resultados_nuevos();

create trigger resultado_version_borrar
after delete on public.resultado
referencing old table as borrados
for each statement execute function public.subir_version_resultados_borrados();

-- Datos para el algoritmo. Las quitas manuales (exclusion) ya vienen
-- descontadas de la disponibilidad; mis_excluidos son las de quien llama,
-- para no sugerirle esos horarios. mi_seleccion es nula para el encargado.
create function public.entrada_en_linea(p_asignacion uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_resultado jsonb;
begin
  if not (public.es_participante(p_asignacion) or public.es_encargado(p_asignacion)) then
    raise exception 'No participas en esta asignación';
  end if;

  select jsonb_build_object(
    'version', a.version_resultados,
    'mi_seleccion', (
      select s.id_seleccion from public.seleccion s
      where s.id_asignacion = p_asignacion and s.id_usuario = (select auth.uid())
    ),
    'mis_excluidos', coalesce((
      select jsonb_agg(e.id_horario)
      from public.exclusion e
      join public.seleccion s on s.id_seleccion = e.id_seleccion
      where e.id_asignacion = p_asignacion and s.id_usuario = (select auth.uid())
    ), '[]'::jsonb),
    'horarios', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', h.id_horario,
        'id_bloque', b.id_bloque,
        'dia', b.dia,
        'hora_inicio', b.hora_inicio,
        'hora_termino', b.hora_termino,
        'cupos', h.cant_ayudantes
      ) order by b.dia, b.hora_inicio, h.id_horario)
      from public.horario h
      join public.bloque b on b.id_bloque = h.id_bloque
      where h.id_asignacion = p_asignacion
    ), '[]'::jsonb),
    'selecciones', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id_seleccion,
        'maximo', s.cant_ayudantias,
        'horarios', coalesce((
          select jsonb_agg(sh.id_horario)
          from public.seleccion_horario sh
          where sh.id_seleccion = s.id_seleccion
            and not exists (
              select 1 from public.exclusion e
              where e.id_seleccion = sh.id_seleccion and e.id_horario = sh.id_horario
            )
        ), '[]'::jsonb)
      ) order by s.id_seleccion)
      from public.seleccion s
      where s.id_asignacion = p_asignacion
    ), '[]'::jsonb),
    'fijas', coalesce((
      select jsonb_agg(jsonb_build_object('s', r.id_seleccion, 'h', r.id_horario))
      from public.resultado r
      where r.id_asignacion = p_asignacion and r.origen = 'manual'
    ), '[]'::jsonb),
    'previas', coalesce((
      select jsonb_agg(jsonb_build_object('s', r.id_seleccion, 'h', r.id_horario))
      from public.resultado r
      where r.id_asignacion = p_asignacion and r.origen = 'automatica'
    ), '[]'::jsonb)
  )
  into v_resultado
  from public.asignacion a
  where a.id_asignacion = p_asignacion;

  return v_resultado;
end;
$$;

-- Reemplaza los resultados automáticos por p_resultados
-- ([{"s": id_seleccion, "h": id_horario}, ...]). Devuelve false, sin cambiar
-- nada, si la versión ya no es p_version. Rechaza un resultado que no respete
-- la disponibilidad, las quitas manuales, los cupos, los máximos o los
-- choques, o en que alguien (salvo quien llama) pierda ayudantías.
create function public.guardar_en_linea(
  p_asignacion uuid,
  p_version bigint,
  p_resultados jsonb
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_version bigint;
  v_mia uuid;
  v_protegidas jsonb;
begin
  if not (public.es_participante(p_asignacion) or public.es_encargado(p_asignacion)) then
    raise exception 'No participas en esta asignación';
  end if;

  select version_resultados into v_version
  from public.asignacion
  where id_asignacion = p_asignacion
  for update;
  if v_version is distinct from p_version then
    return false;
  end if;

  select id_seleccion into v_mia
  from public.seleccion
  where id_asignacion = p_asignacion and id_usuario = (select auth.uid());

  -- Cuántas ayudantías automáticas válidas tiene hoy cada persona: siguen en
  -- su disponibilidad, no fueron quitadas, su horario no está sobre el cupo y
  -- no pasan su máximo. Nadie puede quedar con menos (salvo quien llama, que
  -- puede haber desmarcado un bloque).
  select coalesce(jsonb_object_agg(t.id_seleccion, t.n), '{}'::jsonb)
  into v_protegidas
  from (
    select r.id_seleccion,
      least(
        count(*),
        greatest(0, max(s.cant_ayudantias) - (
          select count(*) from public.resultado m
          where m.id_seleccion = r.id_seleccion and m.origen = 'manual'
        ))
      ) as n
    from public.resultado r
    join public.seleccion s on s.id_seleccion = r.id_seleccion
    join public.horario h on h.id_horario = r.id_horario
    where r.id_asignacion = p_asignacion
      and r.origen = 'automatica'
      and r.id_seleccion is distinct from v_mia
      and exists (
        select 1 from public.seleccion_horario sh
        where sh.id_seleccion = r.id_seleccion and sh.id_horario = r.id_horario
      )
      and not exists (
        select 1 from public.exclusion e
        where e.id_seleccion = r.id_seleccion and e.id_horario = r.id_horario
      )
      and (
        select count(*) from public.resultado o where o.id_horario = r.id_horario
      ) <= h.cant_ayudantes
    group by r.id_seleccion
  ) t;

  delete from public.resultado
  where id_asignacion = p_asignacion and origen = 'automatica';

  -- Las llaves foráneas compuestas impiden ids de otra asignación.
  insert into public.resultado (id_seleccion, id_horario, id_asignacion, origen)
  select (r ->> 's')::uuid, (r ->> 'h')::uuid, p_asignacion, 'automatica'
  from jsonb_array_elements(coalesce(p_resultados, '[]'::jsonb)) as r
  on conflict do nothing;

  if exists (
    select 1 from public.resultado r
    where r.id_asignacion = p_asignacion
      and r.origen = 'automatica'
      and (
        not exists (
          select 1 from public.seleccion_horario sh
          where sh.id_seleccion = r.id_seleccion and sh.id_horario = r.id_horario
        )
        or exists (
          select 1 from public.exclusion e
          where e.id_seleccion = r.id_seleccion and e.id_horario = r.id_horario
        )
      )
  ) then
    raise exception 'Resultado no válido: fuera de la disponibilidad';
  end if;

  if exists (
    select 1
    from public.horario h
    where h.id_asignacion = p_asignacion
      and (
        select count(*) from public.resultado r
        where r.id_horario = h.id_horario and r.origen = 'automatica'
      ) > greatest(0, h.cant_ayudantes - (
        select count(*) from public.resultado r
        where r.id_horario = h.id_horario and r.origen = 'manual'
      ))
  ) then
    raise exception 'Resultado no válido: supera los cupos de un horario';
  end if;

  if exists (
    select 1
    from public.seleccion s
    where s.id_asignacion = p_asignacion
      and (
        select count(*) from public.resultado r
        where r.id_seleccion = s.id_seleccion and r.origen = 'automatica'
      ) > greatest(0, s.cant_ayudantias - (
        select count(*) from public.resultado r
        where r.id_seleccion = s.id_seleccion and r.origen = 'manual'
      ))
  ) then
    raise exception 'Resultado no válido: supera el máximo de una persona';
  end if;

  if exists (
    select 1
    from public.resultado r1
    join public.horario h1 on h1.id_horario = r1.id_horario
    join public.bloque b1 on b1.id_bloque = h1.id_bloque
    join public.resultado r2
      on r2.id_seleccion = r1.id_seleccion and r2.id_horario <> r1.id_horario
    join public.horario h2 on h2.id_horario = r2.id_horario
    join public.bloque b2 on b2.id_bloque = h2.id_bloque
    where r1.id_asignacion = p_asignacion
      and r1.origen = 'automatica'
      and b1.dia = b2.dia
      and b1.hora_inicio < b2.hora_termino
      and b2.hora_inicio < b1.hora_termino
  ) then
    raise exception 'Resultado no válido: horarios que chocan';
  end if;

  if exists (
    select 1
    from jsonb_each_text(v_protegidas) p
    where (
      select count(*) from public.resultado r
      where r.id_seleccion = p.key::uuid and r.origen = 'automatica'
    ) < p.value::int
  ) then
    raise exception 'Resultado no válido: alguien perdería ayudantías';
  end if;

  return true;
end;
$$;

revoke execute on function
  public.subir_version_resultados_nuevos(),
  public.subir_version_resultados_borrados()
from public, anon, authenticated;

revoke execute on function
  public.entrada_en_linea(uuid),
  public.guardar_en_linea(uuid, bigint, jsonb)
from public, anon;

grant execute on function
  public.entrada_en_linea(uuid),
  public.guardar_en_linea(uuid, bigint, jsonb)
to authenticated;
