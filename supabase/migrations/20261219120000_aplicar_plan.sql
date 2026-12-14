-- Aplicar un plan completo del reporte (T26).
--
-- Un plan (T25) traslada a la vez varios cupos: a otros horarios del
-- encargado o a horarios nuevos en bloques que propusieron los postulantes.
-- aplicar_plan hace todos los traslados en una sola transacción con
-- traspasar_cupo y traspasar_a_bloque (T23); si uno falla, no se aplica
-- nada. Después, la aplicación recalcula la asignación en línea.

-- p_traslados: [{"desde": id_horario, "horario": id_horario, "cupos": n}
--              | {"desde": id_horario, "bloque": id_bloque, "cupos": n}, ...]
-- Los cupos que van a un mismo bloque quedan en un solo horario nuevo.
create function public.aplicar_plan(p_asignacion uuid, p_traslados jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  t jsonb;
  v_desde uuid;
  v_cupos int;
  v_bloque uuid;
  v_hacia uuid;
  v_nuevos jsonb := '{}'::jsonb;
begin
  if not public.es_encargado(p_asignacion) then
    raise exception 'Solo el encargado puede aplicar propuestas';
  end if;
  if jsonb_typeof(p_traslados) is distinct from 'array'
     or jsonb_array_length(p_traslados) = 0
     or jsonb_array_length(p_traslados) > 500 then
    raise exception 'Plan no válido';
  end if;

  for t in select * from jsonb_array_elements(p_traslados) loop
    v_desde := (t ->> 'desde')::uuid;
    v_cupos := (t ->> 'cupos')::int;
    if v_cupos is null or v_cupos < 1 or v_cupos > 1000 or not exists (
      select 1 from public.horario
      where id_horario = v_desde and id_asignacion = p_asignacion
    ) then
      raise exception 'Plan no válido';
    end if;

    if t ? 'horario' and not t ? 'bloque' then
      v_hacia := (t ->> 'horario')::uuid;
    elsif t ? 'bloque' and not t ? 'horario' then
      v_bloque := (t ->> 'bloque')::uuid;
      v_hacia := (v_nuevos ->> v_bloque::text)::uuid;
      if v_hacia is null then
        -- El plan supone que el bloque no tiene horario: si ahora tiene, el
        -- reporte quedó viejo.
        if exists (
          select 1 from public.horario
          where id_asignacion = p_asignacion and id_bloque = v_bloque
        ) then
          raise exception 'El bloque ya tiene un horario';
        end if;
        v_hacia := public.traspasar_a_bloque(v_desde, v_bloque);
        v_nuevos := v_nuevos || jsonb_build_object(v_bloque::text, v_hacia);
        v_cupos := v_cupos - 1;
      end if;
    else
      raise exception 'Plan no válido';
    end if;

    -- traspasar_cupo revisa que el destino sea de la misma asignación y que
    -- al origen le queden cupos.
    for i in 1..v_cupos loop
      perform public.traspasar_cupo(v_desde, v_hacia);
    end loop;
  end loop;
end;
$$;

revoke execute on function public.aplicar_plan(uuid, jsonb) from public, anon;
grant execute on function public.aplicar_plan(uuid, jsonb) to authenticated;
