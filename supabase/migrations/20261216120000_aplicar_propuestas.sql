-- Propuestas para completar la asignación (T23).
--
-- Una función por tipo de propuesta. Cada una se aplica en una sola
-- transacción y solo la puede usar el encargado de la asignación. Después de
-- aplicarla, la aplicación recalcula la asignación en línea.

-- Pasa un cupo de un horario a otro de la misma asignación.
create function public.traspasar_cupo(p_desde uuid, p_hacia uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_asignacion uuid;
begin
  select id_asignacion into v_asignacion
  from public.horario
  where id_horario = p_desde;
  if v_asignacion is null or not public.es_encargado(v_asignacion) then
    raise exception 'Solo el encargado puede aplicar propuestas';
  end if;
  if p_hacia = p_desde or not exists (
    select 1 from public.horario
    where id_horario = p_hacia and id_asignacion = v_asignacion
  ) then
    raise exception 'Horario de destino no válido';
  end if;

  update public.horario
  set cant_ayudantes = cant_ayudantes - 1
  where id_horario = p_desde and cant_ayudantes > 0;
  if not found then
    raise exception 'El horario ya no tiene cupos';
  end if;

  update public.horario
  set cant_ayudantes = cant_ayudantes + 1
  where id_horario = p_hacia;
end;
$$;

-- Crea un horario de un cupo en un bloque y le pasa el cupo de p_desde.
-- heredar_disponibilidad deja disponibles a quienes marcaron el bloque.
create function public.traspasar_a_bloque(p_desde uuid, p_bloque uuid)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_asignacion uuid;
  v_horario uuid;
begin
  select id_asignacion into v_asignacion
  from public.horario
  where id_horario = p_desde;
  if v_asignacion is null or not public.es_encargado(v_asignacion) then
    raise exception 'Solo el encargado puede aplicar propuestas';
  end if;

  update public.horario
  set cant_ayudantes = cant_ayudantes - 1
  where id_horario = p_desde and cant_ayudantes > 0;
  if not found then
    raise exception 'El horario ya no tiene cupos';
  end if;

  -- El trigger horario_bloque_valido rechaza un bloque de otra planilla.
  insert into public.horario (id_asignacion, id_bloque, cant_ayudantes)
  values (v_asignacion, p_bloque, 1)
  returning id_horario into v_horario;
  return v_horario;
end;
$$;

-- Asigna a una persona a un horario que no marcó, como ajuste manual. Deja
-- los horarios automáticos que chocan con él (el recálculo los reasigna).
create function public.asignar_fuera_de_disponibilidad(
  p_horario uuid,
  p_seleccion uuid
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_asignacion uuid;
begin
  select id_asignacion into v_asignacion
  from public.horario
  where id_horario = p_horario;
  if v_asignacion is null or not public.es_encargado(v_asignacion) then
    raise exception 'Solo el encargado puede aplicar propuestas';
  end if;

  delete from public.resultado r
  using public.horario h, public.bloque b, public.horario n, public.bloque bn
  where r.id_seleccion = p_seleccion
    and r.origen = 'automatica'
    and h.id_horario = r.id_horario
    and b.id_bloque = h.id_bloque
    and n.id_horario = p_horario
    and bn.id_bloque = n.id_bloque
    and b.dia = bn.dia
    and b.hora_inicio < bn.hora_termino
    and bn.hora_inicio < b.hora_termino;

  -- Las llaves foráneas compuestas impiden una selección de otra asignación.
  insert into public.resultado (id_seleccion, id_horario, id_asignacion, origen)
  values (p_seleccion, p_horario, v_asignacion, 'manual')
  on conflict (id_seleccion, id_horario) do update set origen = 'manual';

  delete from public.exclusion
  where id_seleccion = p_seleccion and id_horario = p_horario;
end;
$$;

-- Crea avisos ([{"s": id_seleccion, "bloques": [id_bloque, ...]}, ...]) y,
-- si p_cambiar_plazo, fija el plazo (nulo lo quita).
create function public.avisar_postulantes(
  p_asignacion uuid,
  p_avisos jsonb,
  p_cambiar_plazo boolean default false,
  p_plazo timestamptz default null
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not public.es_encargado(p_asignacion) then
    raise exception 'Solo el encargado puede aplicar propuestas';
  end if;
  if jsonb_array_length(coalesce(p_avisos, '[]'::jsonb)) = 0 then
    raise exception 'No hay a quién avisar';
  end if;

  -- validar_bloques_aviso revisa que los bloques sean de la planilla.
  insert into public.aviso (id_asignacion, id_seleccion, bloques)
  select p_asignacion,
    (a ->> 's')::uuid,
    array(select jsonb_array_elements_text(a -> 'bloques')::uuid)
  from jsonb_array_elements(p_avisos) as a;

  if p_cambiar_plazo then
    update public.asignacion
    set plazo = p_plazo
    where id_asignacion = p_asignacion;
  end if;
end;
$$;

-- Quita un cupo a un horario.
create function public.bajar_cupo(p_horario uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_asignacion uuid;
begin
  select id_asignacion into v_asignacion
  from public.horario
  where id_horario = p_horario;
  if v_asignacion is null or not public.es_encargado(v_asignacion) then
    raise exception 'Solo el encargado puede aplicar propuestas';
  end if;

  update public.horario
  set cant_ayudantes = cant_ayudantes - 1
  where id_horario = p_horario and cant_ayudantes > 0;
  if not found then
    raise exception 'El horario ya no tiene cupos';
  end if;
end;
$$;

revoke execute on function
  public.traspasar_cupo(uuid, uuid),
  public.traspasar_a_bloque(uuid, uuid),
  public.asignar_fuera_de_disponibilidad(uuid, uuid),
  public.avisar_postulantes(uuid, jsonb, boolean, timestamptz),
  public.bajar_cupo(uuid)
from public, anon;

grant execute on function
  public.traspasar_cupo(uuid, uuid),
  public.traspasar_a_bloque(uuid, uuid),
  public.asignar_fuera_de_disponibilidad(uuid, uuid),
  public.avisar_postulantes(uuid, jsonb, boolean, timestamptz),
  public.bajar_cupo(uuid)
to authenticated;
