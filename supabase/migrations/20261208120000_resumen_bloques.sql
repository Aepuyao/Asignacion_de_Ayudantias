-- Resumen por bloque para la grilla del participante: cupos totales y
-- cuántas personas marcaron el bloque. Por RLS el participante solo ve su
-- propia disponibilidad, así que esta función entrega únicamente los conteos.

create function public.resumen_bloques(p_asignacion uuid)
returns table (id_bloque uuid, cupos integer, postulantes integer)
language sql
stable
security definer
set search_path = ''
as $$
  select
    h.id_bloque,
    sum(h.cant_ayudantes)::integer,
    (
      select count(distinct sh.id_seleccion)::integer
      from public.seleccion_horario sh
      join public.horario h2 on h2.id_horario = sh.id_horario
      where h2.id_asignacion = p_asignacion and h2.id_bloque = h.id_bloque
    )
  from public.horario h
  where h.id_asignacion = p_asignacion
    and (public.es_participante(p_asignacion) or public.es_encargado(p_asignacion))
  group by h.id_bloque;
$$;

revoke execute on function public.resumen_bloques(uuid) from public, anon;
grant execute on function public.resumen_bloques(uuid) to authenticated;
