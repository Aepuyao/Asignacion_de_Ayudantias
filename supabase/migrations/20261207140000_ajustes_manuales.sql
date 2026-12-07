-- Ajustes manuales del resultado (T15).
--
-- Agregar a alguien crea un resultado con origen 'manual'. Quitar a alguien
-- borra su resultado y lo anota en exclusion, para que al volver a generar
-- el algoritmo no lo ponga de nuevo en ese horario.

create table public.exclusion (
  id_seleccion uuid not null,
  id_horario uuid not null,
  id_asignacion uuid not null,
  primary key (id_seleccion, id_horario),
  foreign key (id_seleccion, id_asignacion)
    references public.seleccion (id_seleccion, id_asignacion) on delete cascade,
  foreign key (id_horario, id_asignacion)
    references public.horario (id_horario, id_asignacion) on delete cascade
);

create index on public.exclusion (id_horario);
create index on public.exclusion (id_asignacion);

alter table public.exclusion enable row level security;
revoke all on public.exclusion from anon;

create policy "exclusion: encargado" on public.exclusion
for all to authenticated
using (public.es_encargado(id_asignacion))
with check (public.es_encargado(id_asignacion));

-- Agrega a una persona a un horario como ajuste manual. Si ya estaba por el
-- algoritmo, el resultado pasa a ser manual (se mantiene al regenerar).
create function public.agregar_ayudante(p_horario uuid, p_seleccion uuid)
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
    raise exception 'Solo el encargado puede ajustar la asignación';
  end if;

  insert into public.resultado (id_seleccion, id_horario, id_asignacion, origen)
  values (p_seleccion, p_horario, v_asignacion, 'manual')
  on conflict (id_seleccion, id_horario) do update set origen = 'manual';

  delete from public.exclusion
  where id_seleccion = p_seleccion and id_horario = p_horario;
end;
$$;

-- Quita a una persona de un horario y recuerda que no debe volver a él.
create function public.quitar_ayudante(p_horario uuid, p_seleccion uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_asignacion uuid;
  v_borrados int;
begin
  select id_asignacion into v_asignacion
  from public.horario
  where id_horario = p_horario;

  if v_asignacion is null or not public.es_encargado(v_asignacion) then
    raise exception 'Solo el encargado puede ajustar la asignación';
  end if;

  delete from public.resultado
  where id_seleccion = p_seleccion and id_horario = p_horario;
  get diagnostics v_borrados = row_count;

  if v_borrados > 0 then
    insert into public.exclusion (id_seleccion, id_horario, id_asignacion)
    values (p_seleccion, p_horario, v_asignacion)
    on conflict do nothing;
  end if;
end;
$$;

revoke execute on function
  public.agregar_ayudante(uuid, uuid),
  public.quitar_ayudante(uuid, uuid)
from public, anon;

grant execute on function
  public.agregar_ayudante(uuid, uuid),
  public.quitar_ayudante(uuid, uuid)
to authenticated;
