-- Avisos automáticos para completar la asignación (T24).
--
-- El sistema intenta completar la asignación sin el encargado: cuando ya se
-- registró buena parte de los ayudantes y quedan cupos sin cubrir, avisa por
-- sí solo a quienes pueden ayudar marcando un bloque más. La aplicación
-- calcula los avisos tras cada recálculo en línea y los sincroniza con
-- sincronizar_avisos_sistema; cada persona tiene a lo más un aviso del
-- sistema vigente. Los avisos del encargado no se tocan.

-- ---------------------------------------------------------------------------
-- Origen del aviso
-- ---------------------------------------------------------------------------

alter table public.aviso
  add column origen text not null default 'encargado'
  check (origen in ('encargado', 'sistema'));

create unique index aviso_sistema_unico
on public.aviso (id_seleccion)
where origen = 'sistema';

-- El encargado solo crea avisos propios; los del sistema los crea
-- sincronizar_avisos_sistema.
drop policy "aviso: crear" on public.aviso;
create policy "aviso: crear" on public.aviso
for insert to authenticated
with check (public.es_encargado(id_asignacion) and origen = 'encargado');

-- ---------------------------------------------------------------------------
-- Umbral
-- ---------------------------------------------------------------------------

-- Se avisa desde que la suma de los máximos de ayudantías de quienes marcaron
-- al menos un bloque llega al 70% de los cupos totales. La aplicación revisa
-- lo mismo (alcanzaUmbralAvisos).
create function public.umbral_avisos_alcanzado(p_asignacion uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  with cupos as (
    select coalesce(sum(h.cant_ayudantes), 0) as n
    from public.horario h
    where h.id_asignacion = p_asignacion
  ),
  registrados as (
    select coalesce(sum(s.cant_ayudantias), 0) as n
    from public.seleccion s
    where s.id_asignacion = p_asignacion
      and exists (
        select 1 from public.seleccion_bloque sb
        where sb.id_seleccion = s.id_seleccion
      )
  )
  select c.n > 0 and r.n * 100 >= c.n * 70
  from cupos c, registrados r;
$$;

-- ---------------------------------------------------------------------------
-- Sincronizar los avisos del sistema
-- ---------------------------------------------------------------------------

-- Deja vigentes exactamente los avisos de p_avisos
-- ([{"s": id_seleccion, "bloques": [id_bloque, ...]}, ...]):
--
-- - Bajo el umbral, o si no faltan cupos, borra todos los del sistema.
-- - A cada persona se le quitan los bloques repetidos y los que ya marcó;
--   si no le queda ninguno, no tiene aviso.
-- - Si cambian los bloques pedidos, el aviso se actualiza y vuelve a quedar
--   sin leer; si no cambian, queda como está.
-- - Las personas deben ser de la asignación y los bloques de su planilla
--   (validar_bloques_aviso).
--
-- La llama la aplicación tras guardar el recálculo en línea, con los datos
-- de quien recalcula (participante o encargado).
create function public.sincronizar_avisos_sistema(
  p_asignacion uuid,
  p_avisos jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_activos boolean;
begin
  if not (public.es_participante(p_asignacion) or public.es_encargado(p_asignacion)) then
    raise exception 'No participas en esta asignación';
  end if;
  if jsonb_typeof(coalesce(p_avisos, '[]'::jsonb)) <> 'array' then
    raise exception 'Avisos no válidos';
  end if;
  if exists (
    select 1
    from jsonb_array_elements(coalesce(p_avisos, '[]'::jsonb)) as a
    where not exists (
      select 1 from public.seleccion s
      where s.id_asignacion = p_asignacion
        and s.id_seleccion::text = a ->> 's'
    )
  ) then
    raise exception 'Hay personas que no son de la asignación';
  end if;
  if (
    select count(*) <> count(distinct a ->> 's')
    from jsonb_array_elements(coalesce(p_avisos, '[]'::jsonb)) as a
  ) then
    raise exception 'Hay personas repetidas';
  end if;

  -- Una sola sincronización a la vez por asignación.
  perform 1 from public.asignacion
  where id_asignacion = p_asignacion
  for update;

  v_activos := public.umbral_avisos_alcanzado(p_asignacion)
    and exists (
      select 1 from public.horario h
      where h.id_asignacion = p_asignacion
        and h.cant_ayudantes > (
          select count(*) from public.resultado r
          where r.id_horario = h.id_horario
        )
    );

  -- validar_bloques_aviso revisa que los bloques sean de la planilla.
  with pedidos as (
    select p.id_seleccion, p.bloques
    from (
      select (a ->> 's')::uuid as id_seleccion,
        -- Sin repetir, en el orden en que llegan (por día y hora).
        array(
          select x.b
          from (
            select b::uuid as b, min(n) as n
            from jsonb_array_elements_text(a -> 'bloques') with ordinality as t (b, n)
            group by b::uuid
          ) x
          where not exists (
            select 1 from public.seleccion_bloque sb
            where sb.id_seleccion = (a ->> 's')::uuid
              and sb.id_bloque = x.b
          )
          order by x.n
        ) as bloques
      from jsonb_array_elements(coalesce(p_avisos, '[]'::jsonb)) as a
      where v_activos
    ) p
    where cardinality(p.bloques) > 0
  ),
  retirados as (
    delete from public.aviso v
    where v.id_asignacion = p_asignacion
      and v.origen = 'sistema'
      and not exists (
        select 1 from pedidos p where p.id_seleccion = v.id_seleccion
      )
  )
  insert into public.aviso (id_asignacion, id_seleccion, bloques, origen)
  select p_asignacion, p.id_seleccion, p.bloques, 'sistema'
  from pedidos p
  on conflict (id_seleccion) where origen = 'sistema'
  do update set
    bloques = excluded.bloques,
    creado_en = now(),
    leido_en = null
  where public.aviso.bloques is distinct from excluded.bloques;
end;
$$;

-- ---------------------------------------------------------------------------
-- Datos para el algoritmo
-- ---------------------------------------------------------------------------

-- Igual que en T21, y además por persona: si marcó algún bloque (para el
-- umbral) y los horarios de los que el encargado la sacó (no se le piden en
-- un aviso).
create or replace function public.entrada_en_linea(p_asignacion uuid)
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
        ), '[]'::jsonb),
        'registrada', exists (
          select 1 from public.seleccion_bloque sb
          where sb.id_seleccion = s.id_seleccion
        ),
        'excluidos', coalesce((
          select jsonb_agg(e.id_horario)
          from public.exclusion e
          where e.id_seleccion = s.id_seleccion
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


revoke execute on function public.umbral_avisos_alcanzado(uuid)
from public, anon, authenticated;

revoke execute on function public.sincronizar_avisos_sistema(uuid, jsonb)
from public, anon;

grant execute on function public.sincronizar_avisos_sistema(uuid, jsonb)
to authenticated;
