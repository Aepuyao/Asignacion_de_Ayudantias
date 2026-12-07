-- Disponibilidad del participante por bloque (T11).
--
-- El participante marca bloques, no horarios: marcar un bloque lo deja
-- disponible para todos los horarios de ese bloque en la asignación.

-- Última vez que el participante cambió su disponibilidad. Nula si todavía no
-- responde. Solo la actualiza marcar_bloques.
alter table public.seleccion add column disponibilidad_en timestamptz;

-- Marca (p_marcar = true) o desmarca los bloques dados para la selección del
-- usuario en la asignación. Una sola llamada por clic o arrastre.
create function public.marcar_bloques(
  p_asignacion uuid,
  p_bloques uuid[],
  p_marcar boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_seleccion uuid;
begin
  select id_seleccion into v_seleccion
  from public.seleccion
  where id_asignacion = p_asignacion and id_usuario = (select auth.uid());

  if v_seleccion is null then
    raise exception 'No participas en esta asignación';
  end if;

  if p_marcar then
    insert into public.seleccion_horario (id_seleccion, id_horario, id_asignacion)
    select v_seleccion, h.id_horario, p_asignacion
    from public.horario h
    where h.id_asignacion = p_asignacion
      and h.id_bloque = any (p_bloques)
    on conflict do nothing;
  else
    delete from public.seleccion_horario sh
    using public.horario h
    where sh.id_seleccion = v_seleccion
      and h.id_horario = sh.id_horario
      and h.id_bloque = any (p_bloques);
  end if;

  update public.seleccion
  set disponibilidad_en = now()
  where id_seleccion = v_seleccion;
end;
$$;

revoke execute on function public.marcar_bloques(uuid, uuid[], boolean)
from public, anon;
grant execute on function public.marcar_bloques(uuid, uuid[], boolean)
to authenticated;

-- Un horario nuevo hereda la disponibilidad de su bloque: quien ya marcó ese
-- bloque queda disponible también para el horario agregado después.
create function public.heredar_disponibilidad()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.seleccion_horario (id_seleccion, id_horario, id_asignacion)
  select distinct sh.id_seleccion, new.id_horario, new.id_asignacion
  from public.seleccion_horario sh
  join public.horario h on h.id_horario = sh.id_horario
  where h.id_asignacion = new.id_asignacion
    and h.id_bloque = new.id_bloque
    and h.id_horario <> new.id_horario
  on conflict do nothing;
  return null;
end;
$$;

revoke execute on function public.heredar_disponibilidad() from public, anon, authenticated;

create trigger horario_hereda_disponibilidad
after insert on public.horario
for each row execute function public.heredar_disponibilidad();
