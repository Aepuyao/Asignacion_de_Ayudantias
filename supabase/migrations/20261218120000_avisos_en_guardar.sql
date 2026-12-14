-- Avisos del sistema junto con el recálculo (T24, correcciones de revisión).
--
-- En 20261217120000_avisos_sistema cualquier participante podía llamar a
-- sincronizar_avisos_sistema por separado, y un recálculo con datos viejos
-- podía pisar los avisos de uno más nuevo. Ahora:
--
-- - sincronizar_avisos_sistema es interna y solo acepta bloques que la
--   persona podría tomar (con un horario con cupos del que no la sacaron).
-- - guardar_en_linea recibe los avisos y los sincroniza en la misma
--   transacción que el resultado, con la misma versión.

-- ---------------------------------------------------------------------------
-- Sincronizar los avisos del sistema
-- ---------------------------------------------------------------------------

-- Deja vigentes exactamente los avisos de p_avisos
-- ([{"s": id_seleccion, "bloques": [id_bloque, ...]}, ...]):
--
-- - Bajo el umbral, o si no faltan cupos, borra todos los del sistema.
-- - A cada persona se le dejan solo los bloques que podría tomar: tienen un
--   horario de la asignación con cupos del que el encargado no la sacó, y
--   todavía no los marcó. Sin repetir, en el orden en que llegan. Si no le
--   queda ninguno, no tiene aviso.
-- - Si cambian los bloques pedidos, el aviso se actualiza y vuelve a quedar
--   sin leer; si no cambian, queda como está.
--
-- Es interna: solo la llama guardar_en_linea, tras validar el resultado y la
-- versión.
create or replace function public.sincronizar_avisos_sistema(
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

  v_activos := public.umbral_avisos_alcanzado(p_asignacion)
    and exists (
      select 1 from public.horario h
      where h.id_asignacion = p_asignacion
        and h.cant_ayudantes > (
          select count(*) from public.resultado r
          where r.id_horario = h.id_horario
        )
    );

  with pedidos as (
    select p.id_seleccion, p.bloques
    from (
      select (a ->> 's')::uuid as id_seleccion,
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
            and exists (
              select 1 from public.horario h
              where h.id_asignacion = p_asignacion
                and h.id_bloque = x.b
                and h.cant_ayudantes > 0
                and not exists (
                  select 1 from public.exclusion e
                  where e.id_seleccion = (a ->> 's')::uuid
                    and e.id_horario = h.id_horario
                )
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
-- Guardar el recálculo con sus avisos
-- ---------------------------------------------------------------------------

-- Igual que en T21, con p_avisos: si viene, tras validar el resultado se
-- sincronizan los avisos del sistema en la misma transacción. Así un
-- recálculo con datos viejos no puede pisar los avisos de uno más nuevo (la
-- versión ya cambió) y nadie puede cambiarlos sin guardar un resultado
-- válido.
drop function public.guardar_en_linea(uuid, bigint, jsonb);

create function public.guardar_en_linea(
  p_asignacion uuid,
  p_version bigint,
  p_resultados jsonb,
  p_avisos jsonb default null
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

  -- Los avisos se calcularon con los mismos datos que el resultado: se
  -- guardan juntos, con la misma versión.
  if p_avisos is not null then
    perform public.sincronizar_avisos_sistema(p_asignacion, p_avisos);
  end if;

  return true;
end;
$$;


revoke execute on function public.sincronizar_avisos_sistema(uuid, jsonb)
from public, anon, authenticated;

revoke execute on function public.guardar_en_linea(uuid, bigint, jsonb, jsonb)
from public, anon;

grant execute on function public.guardar_en_linea(uuid, bigint, jsonb, jsonb)
to authenticated;
