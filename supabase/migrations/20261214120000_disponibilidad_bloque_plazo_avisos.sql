-- Disponibilidad por bloque, plazo y avisos (T20).
--
-- Para completar la asignación hace falta saber en qué bloques sin horario
-- podría hacer ayudantía cada participante, tener un plazo de disponibilidad
-- y poder pedirle a alguien que marque bloques concretos. El cambio es
-- aditivo: seleccion_horario se mantiene y el algoritmo la sigue leyendo.

-- ---------------------------------------------------------------------------
-- Disponibilidad por bloque
-- ---------------------------------------------------------------------------

-- Todos los bloques que marcó cada participante, tengan horario o no. Es la
-- fuente de verdad de la disponibilidad: seleccion_horario se deriva de ella
-- para los bloques que tienen horarios.
create table public.seleccion_bloque (
  id_seleccion uuid not null,
  id_bloque uuid not null references public.bloque (id_bloque) on delete cascade,
  id_asignacion uuid not null,
  primary key (id_seleccion, id_bloque),
  foreign key (id_seleccion, id_asignacion)
    references public.seleccion (id_seleccion, id_asignacion) on delete cascade
);

create index on public.seleccion_bloque (id_bloque);
create index on public.seleccion_bloque (id_asignacion);

-- El bloque debe pertenecer a la planilla de la asignación.
create function public.validar_bloque_seleccion()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1
    from public.bloque b
    join public.asignacion a on a.id_planilla = b.id_planilla
    where b.id_bloque = new.id_bloque
      and a.id_asignacion = new.id_asignacion
  ) then
    raise exception 'El bloque no pertenece a la planilla de la asignación';
  end if;
  return new;
end;
$$;

create trigger seleccion_bloque_valido
before insert or update of id_bloque, id_asignacion on public.seleccion_bloque
for each row execute function public.validar_bloque_seleccion();

-- Las marcas que ya existen pasan a la tabla nueva.
insert into public.seleccion_bloque (id_seleccion, id_bloque, id_asignacion)
select distinct sh.id_seleccion, h.id_bloque, sh.id_asignacion
from public.seleccion_horario sh
join public.horario h on h.id_horario = sh.id_horario
on conflict do nothing;

-- Una asignación con horarios o con disponibilidad registrada no puede cambiar
-- de planilla: sus bloques dejarían de ser válidos.
create or replace function public.impedir_cambio_planilla()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.id_planilla is distinct from old.id_planilla
     and (
       exists (select 1 from public.horario where id_asignacion = old.id_asignacion)
       or exists (select 1 from public.seleccion_bloque where id_asignacion = old.id_asignacion)
     ) then
    raise exception 'La asignación ya tiene horarios o disponibilidad; no puede cambiar de planilla';
  end if;
  return new;
end;
$$;

-- Marca o desmarca bloques en seleccion_bloque y, para los bloques que tienen
-- horarios, también en seleccion_horario. Un bloque sin horario queda
-- guardado: si después se crea un horario ahí, la persona queda disponible.
create or replace function public.marcar_bloques(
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
    -- El trigger seleccion_bloque_valido rechaza bloques de otra planilla.
    insert into public.seleccion_bloque (id_seleccion, id_bloque, id_asignacion)
    select v_seleccion, b, p_asignacion
    from unnest(p_bloques) as b
    on conflict do nothing;

    insert into public.seleccion_horario (id_seleccion, id_horario, id_asignacion)
    select v_seleccion, h.id_horario, p_asignacion
    from public.horario h
    where h.id_asignacion = p_asignacion
      and h.id_bloque = any (p_bloques)
    on conflict do nothing;
  else
    delete from public.seleccion_bloque
    where id_seleccion = v_seleccion
      and id_bloque = any (p_bloques);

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

-- Un horario nuevo queda disponible para quienes marcaron su bloque, aunque
-- antes no hubiera ningún horario en ese bloque.
create or replace function public.heredar_disponibilidad()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.seleccion_horario (id_seleccion, id_horario, id_asignacion)
  select sb.id_seleccion, new.id_horario, new.id_asignacion
  from public.seleccion_bloque sb
  where sb.id_asignacion = new.id_asignacion
    and sb.id_bloque = new.id_bloque
  on conflict do nothing;
  return null;
end;
$$;

-- ---------------------------------------------------------------------------
-- Horarios sin cupos
-- ---------------------------------------------------------------------------

-- Un horario puede quedar con 0 cupos cuando su cupo se traspasa a otro
-- horario (T23). El algoritmo y las vistas lo tratan como horario sin cupos.
alter table public.horario drop constraint horario_cant_ayudantes_check;
alter table public.horario add constraint horario_cant_ayudantes_check
  check (cant_ayudantes >= 0);

-- ---------------------------------------------------------------------------
-- Plazo
-- ---------------------------------------------------------------------------

-- Fecha límite para registrar disponibilidad. Es informativa: no bloquea a
-- los participantes. Solo el encargado la cambia (política "asignacion:
-- editar").
alter table public.asignacion add column plazo timestamptz;

-- ---------------------------------------------------------------------------
-- Avisos
-- ---------------------------------------------------------------------------

-- Pedido del encargado a un participante para que marque bloques concretos.
create table public.aviso (
  id_aviso uuid primary key default gen_random_uuid(),
  id_asignacion uuid not null,
  id_seleccion uuid not null,
  bloques uuid[] not null check (cardinality(bloques) > 0),
  creado_en timestamptz not null default now(),
  leido_en timestamptz,
  foreign key (id_seleccion, id_asignacion)
    references public.seleccion (id_seleccion, id_asignacion) on delete cascade
);

create index on public.aviso (id_seleccion);
create index on public.aviso (id_asignacion);

-- Los bloques pedidos deben pertenecer a la planilla de la asignación.
create function public.validar_bloques_aviso()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (
    select 1
    from unnest(new.bloques) as b
    where not exists (
      select 1
      from public.bloque bl
      join public.asignacion a on a.id_planilla = bl.id_planilla
      where bl.id_bloque = b
        and a.id_asignacion = new.id_asignacion
    )
  ) then
    raise exception 'Hay bloques que no pertenecen a la planilla de la asignación';
  end if;
  return new;
end;
$$;

create trigger aviso_bloques_validos
before insert or update of bloques, id_asignacion on public.aviso
for each row execute function public.validar_bloques_aviso();

-- ---------------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------------

revoke execute on function
  public.validar_bloque_seleccion(),
  public.validar_bloques_aviso()
from public, anon, authenticated;

revoke all on public.seleccion_bloque, public.aviso from anon;

-- La disponibilidad solo se cambia con marcar_bloques, para que
-- seleccion_bloque y seleccion_horario no se desincronicen. La aplicación ya
-- no escribía seleccion_horario directamente.
revoke insert, update, delete on public.seleccion_bloque from authenticated;
revoke insert, update, delete on public.seleccion_horario from authenticated;
drop policy "seleccion_horario: marcar" on public.seleccion_horario;
drop policy "seleccion_horario: desmarcar" on public.seleccion_horario;

-- El participante solo puede marcar un aviso como leído.
revoke update on public.aviso from authenticated;
grant update (leido_en) on public.aviso to authenticated;

alter table public.seleccion_bloque enable row level security;
alter table public.aviso enable row level security;

create policy "seleccion_bloque: ver" on public.seleccion_bloque
for select to authenticated
using (public.es_mi_seleccion(id_seleccion) or public.es_encargado(id_asignacion));

create policy "aviso: ver" on public.aviso
for select to authenticated
using (public.es_mi_seleccion(id_seleccion) or public.es_encargado(id_asignacion));

create policy "aviso: crear" on public.aviso
for insert to authenticated
with check (public.es_encargado(id_asignacion));

create policy "aviso: marcar leído" on public.aviso
for update to authenticated
using (public.es_mi_seleccion(id_seleccion))
with check (public.es_mi_seleccion(id_seleccion));

create policy "aviso: borrar" on public.aviso
for delete to authenticated
using (public.es_encargado(id_asignacion));
