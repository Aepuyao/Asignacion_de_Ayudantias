-- Planilla predefinida de bloques horarios de la USM (T05).

-- Nombre visible del bloque, por ejemplo "1-2". Opcional para planillas propias.
alter table public.bloque add column etiqueta text;

-- copiar_planilla ahora también copia la etiqueta.
create or replace function public.copiar_planilla(p_planilla uuid, p_nombre text default null)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_nueva uuid;
begin
  insert into public.planilla (id_usuario, nombre)
  select (select auth.uid()), coalesce(nullif(trim(p_nombre), ''), nombre || ' (copia)')
  from public.planilla
  where id_planilla = p_planilla
  returning id_planilla into v_nueva;

  if v_nueva is null then
    raise exception 'Planilla no encontrada';
  end if;

  insert into public.bloque (id_planilla, dia, hora_inicio, hora_termino, etiqueta)
  select v_nueva, dia, hora_inicio, hora_termino, etiqueta
  from public.bloque
  where id_planilla = p_planilla;

  return v_nueva;
end;
$$;

-- Planilla USM. Sin dueño: predefinida y de solo lectura. Id fijo para poder
-- referenciarla desde la aplicación.
insert into public.planilla (id_planilla, id_usuario, nombre)
values ('00000000-0000-4000-8000-000000000001', null, 'USM');

-- Bloques de 70 minutos con 15 minutos de descanso; almuerzo de 13:40 a 14:40.
-- De lunes (1) a viernes (5). Martes y jueves el bloque 7-8 es libre y no se
-- pueden hacer ayudantías.
insert into public.bloque (id_planilla, dia, hora_inicio, hora_termino, etiqueta)
select '00000000-0000-4000-8000-000000000001', d.dia, b.inicio, b.termino, b.etiqueta
from generate_series(1, 5) as d (dia)
cross join (values
  ('1-2',   '08:15'::time, '09:25'::time),
  ('3-4',   '09:40'::time, '10:50'::time),
  ('5-6',   '11:05'::time, '12:15'::time),
  ('7-8',   '12:30'::time, '13:40'::time),
  ('9-10',  '14:40'::time, '15:50'::time),
  ('11-12', '16:05'::time, '17:15'::time),
  ('13-14', '17:30'::time, '18:40'::time),
  ('15-16', '18:55'::time, '20:05'::time)
) as b (etiqueta, inicio, termino)
where not (d.dia in (2, 4) and b.etiqueta = '7-8');
