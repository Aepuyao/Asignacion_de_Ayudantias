-- Generación de la asignación (T13).

-- Cuándo se generó la asignación por última vez. Nula si nunca se generó.
-- Comparada con seleccion.disponibilidad_en, muestra quién cambió su
-- disponibilidad después.
alter table public.asignacion add column generada_en timestamptz;

-- Guarda el resultado del algoritmo en una sola transacción: reemplaza los
-- resultados automáticos, mantiene los manuales y registra la fecha.
-- p_resultados: [{"id_seleccion": "...", "id_horario": "..."}, ...]
create function public.guardar_asignacion(p_asignacion uuid, p_resultados jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not public.es_encargado(p_asignacion) then
    raise exception 'Solo el encargado puede generar la asignación';
  end if;

  delete from public.resultado
  where id_asignacion = p_asignacion and origen = 'automatica';

  insert into public.resultado (id_seleccion, id_horario, id_asignacion, origen)
  select (r ->> 'id_seleccion')::uuid, (r ->> 'id_horario')::uuid, p_asignacion, 'automatica'
  from jsonb_array_elements(coalesce(p_resultados, '[]'::jsonb)) as r
  on conflict do nothing;

  update public.asignacion
  set generada_en = now()
  where id_asignacion = p_asignacion;
end;
$$;

revoke execute on function public.guardar_asignacion(uuid, jsonb) from public, anon;
grant execute on function public.guardar_asignacion(uuid, jsonb) to authenticated;
