-- Modelo de datos de la versión 1 (T03).
-- Un encargado crea una asignación sobre una planilla de bloques, define sus
-- horarios y entrega un código. Quien ingresa el código crea su selección y
-- marca los horarios en que puede hacer ayudantía. El algoritmo escribe en
-- resultado.

-- ---------------------------------------------------------------------------
-- Tipos
-- ---------------------------------------------------------------------------

create type public.origen_resultado as enum ('automatica', 'manual');

-- ---------------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------------

-- Perfil público de cada cuenta de Supabase Auth.
create table public.usuario (
  id_usuario uuid primary key references auth.users (id) on delete cascade,
  nombre text not null default '',
  email text not null unique
);

-- Planilla de bloques horarios. Sin dueño (id_usuario nulo) es predefinida y
-- de solo lectura, como la de la USM.
create table public.planilla (
  id_planilla uuid primary key default gen_random_uuid(),
  id_usuario uuid references public.usuario (id_usuario) on delete cascade,
  nombre text not null check (length(trim(nombre)) > 0)
);

-- Bloque de una planilla. dia: 1 = lunes ... 7 = domingo.
create table public.bloque (
  id_bloque uuid primary key default gen_random_uuid(),
  id_planilla uuid not null references public.planilla (id_planilla) on delete cascade,
  dia smallint not null check (dia between 1 and 7),
  hora_inicio time not null,
  hora_termino time not null,
  check (hora_termino > hora_inicio),
  unique (id_planilla, dia, hora_inicio)
);

-- Genera un código de 8 caracteres para unirse a una asignación.
create function public.generar_codigo()
returns text
language sql
volatile
set search_path = ''
as $$
  select upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
$$;

-- Proceso de asignación. id_usuario es el encargado.
create table public.asignacion (
  id_asignacion uuid primary key default gen_random_uuid(),
  id_usuario uuid not null references public.usuario (id_usuario) on delete cascade,
  id_planilla uuid not null references public.planilla (id_planilla),
  nombre text not null check (length(trim(nombre)) > 0),
  codigo text not null unique default public.generar_codigo()
);

-- Horario de ayudantía: un bloque de la planilla de la asignación y cuántos
-- ayudantes necesita. La etiqueta distingue horarios en el mismo bloque.
create table public.horario (
  id_horario uuid primary key default gen_random_uuid(),
  id_asignacion uuid not null references public.asignacion (id_asignacion) on delete cascade,
  id_bloque uuid not null references public.bloque (id_bloque),
  etiqueta text,
  cant_ayudantes smallint not null default 1 check (cant_ayudantes > 0),
  -- Permite que seleccion_horario y resultado verifiquen la asignación.
  unique (id_horario, id_asignacion)
);

-- Participación de un usuario en una asignación. cant_ayudantias es el máximo
-- de horarios que puede recibir; solo el encargado lo cambia.
create table public.seleccion (
  id_seleccion uuid primary key default gen_random_uuid(),
  id_usuario uuid not null references public.usuario (id_usuario) on delete cascade,
  id_asignacion uuid not null references public.asignacion (id_asignacion) on delete cascade,
  cant_ayudantias smallint not null default 1 check (cant_ayudantias > 0),
  unique (id_usuario, id_asignacion),
  unique (id_seleccion, id_asignacion)
);

-- Horarios en que el participante puede hacer ayudantía.
create table public.seleccion_horario (
  id_seleccion uuid not null,
  id_horario uuid not null,
  id_asignacion uuid not null,
  primary key (id_seleccion, id_horario),
  foreign key (id_seleccion, id_asignacion)
    references public.seleccion (id_seleccion, id_asignacion) on delete cascade,
  foreign key (id_horario, id_asignacion)
    references public.horario (id_horario, id_asignacion) on delete cascade
);

-- Horarios en que quedó cada selección.
create table public.resultado (
  id_seleccion uuid not null,
  id_horario uuid not null,
  id_asignacion uuid not null,
  origen public.origen_resultado not null default 'automatica',
  primary key (id_seleccion, id_horario),
  foreign key (id_seleccion, id_asignacion)
    references public.seleccion (id_seleccion, id_asignacion) on delete cascade,
  foreign key (id_horario, id_asignacion)
    references public.horario (id_horario, id_asignacion) on delete cascade
);

-- Índices para las claves foráneas que no encabezan otro índice.
create index on public.planilla (id_usuario);
create index on public.asignacion (id_usuario);
create index on public.asignacion (id_planilla);
create index on public.horario (id_asignacion);
create index on public.horario (id_bloque);
create index on public.seleccion (id_asignacion);
create index on public.seleccion_horario (id_horario);
create index on public.seleccion_horario (id_asignacion);
create index on public.resultado (id_horario);
create index on public.resultado (id_asignacion);

-- ---------------------------------------------------------------------------
-- Reglas que no se expresan con claves foráneas
-- ---------------------------------------------------------------------------

-- El bloque de un horario debe pertenecer a la planilla de su asignación.
create function public.validar_bloque_horario()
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

create trigger horario_bloque_valido
before insert or update of id_bloque, id_asignacion on public.horario
for each row execute function public.validar_bloque_horario();

-- Una asignación con horarios no puede cambiar de planilla.
create function public.impedir_cambio_planilla()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.id_planilla is distinct from old.id_planilla
     and exists (select 1 from public.horario where id_asignacion = old.id_asignacion) then
    raise exception 'La asignación ya tiene horarios; no puede cambiar de planilla';
  end if;
  return new;
end;
$$;

create trigger asignacion_planilla_fija
before update of id_planilla on public.asignacion
for each row execute function public.impedir_cambio_planilla();

-- Nadie recibe dos horarios en el mismo bloque.
create function public.validar_bloque_resultado()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (
    select 1
    from public.resultado r
    join public.horario h on h.id_horario = r.id_horario
    where r.id_seleccion = new.id_seleccion
      and r.id_horario <> new.id_horario
      and h.id_bloque = (select id_bloque from public.horario where id_horario = new.id_horario)
  ) then
    raise exception 'La selección ya tiene un horario en ese bloque';
  end if;
  return new;
end;
$$;

create trigger resultado_sin_choque
before insert or update of id_seleccion, id_horario on public.resultado
for each row execute function public.validar_bloque_resultado();

-- ---------------------------------------------------------------------------
-- Perfil automático al registrarse
-- ---------------------------------------------------------------------------

create function public.crear_usuario()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.usuario (id_usuario, nombre, email)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'nombre', new.raw_user_meta_data ->> 'full_name', ''),
    new.email
  );
  return new;
end;
$$;

create trigger al_crear_cuenta
after insert on auth.users
for each row execute function public.crear_usuario();

-- ---------------------------------------------------------------------------
-- Funciones auxiliares para las políticas (security definer evita que las
-- políticas se llamen entre sí en bucle)
-- ---------------------------------------------------------------------------

create function public.es_encargado(p_asignacion uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.asignacion
    where id_asignacion = p_asignacion and id_usuario = (select auth.uid())
  );
$$;

create function public.es_participante(p_asignacion uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.seleccion
    where id_asignacion = p_asignacion and id_usuario = (select auth.uid())
  );
$$;

create function public.es_mi_seleccion(p_seleccion uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.seleccion
    where id_seleccion = p_seleccion and id_usuario = (select auth.uid())
  );
$$;

-- Predefinida, propia o usada por una asignación en la que participo o que
-- administro.
create function public.puede_ver_planilla(p_planilla uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.planilla p
    where p.id_planilla = p_planilla
      and (
        p.id_usuario is null
        or p.id_usuario = (select auth.uid())
        or exists (
          select 1 from public.asignacion a
          where a.id_planilla = p.id_planilla
            and (public.es_encargado(a.id_asignacion) or public.es_participante(a.id_asignacion))
        )
      )
  );
$$;

create function public.es_mi_planilla(p_planilla uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.planilla
    where id_planilla = p_planilla and id_usuario = (select auth.uid())
  );
$$;

-- ---------------------------------------------------------------------------
-- Acciones expuestas a la aplicación (RPC)
-- ---------------------------------------------------------------------------

-- Unirse a una asignación con su código. Devuelve la selección (nueva o la
-- que ya existía).
create function public.unirse_asignacion(p_codigo text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_asignacion uuid;
  v_seleccion uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'Debes iniciar sesión';
  end if;

  select id_asignacion into v_asignacion
  from public.asignacion
  where codigo = upper(trim(p_codigo));

  if v_asignacion is null then
    raise exception 'Código no válido';
  end if;

  insert into public.seleccion (id_usuario, id_asignacion)
  values ((select auth.uid()), v_asignacion)
  on conflict (id_usuario, id_asignacion) do nothing;

  select id_seleccion into v_seleccion
  from public.seleccion
  where id_usuario = (select auth.uid()) and id_asignacion = v_asignacion;

  return v_seleccion;
end;
$$;

-- Copia una planilla visible (por ejemplo, una predefinida) como planilla
-- propia, con todos sus bloques. Devuelve la planilla nueva.
create function public.copiar_planilla(p_planilla uuid, p_nombre text default null)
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

  insert into public.bloque (id_planilla, dia, hora_inicio, hora_termino)
  select v_nueva, dia, hora_inicio, hora_termino
  from public.bloque
  where id_planilla = p_planilla;

  return v_nueva;
end;
$$;

-- Las funciones solo se usan con sesión iniciada.
revoke execute on function
  public.generar_codigo(),
  public.es_encargado(uuid),
  public.es_participante(uuid),
  public.es_mi_seleccion(uuid),
  public.puede_ver_planilla(uuid),
  public.es_mi_planilla(uuid),
  public.unirse_asignacion(text),
  public.copiar_planilla(uuid, text)
from public, anon;

grant execute on function
  public.generar_codigo(),
  public.es_encargado(uuid),
  public.es_participante(uuid),
  public.es_mi_seleccion(uuid),
  public.puede_ver_planilla(uuid),
  public.es_mi_planilla(uuid),
  public.unirse_asignacion(text),
  public.copiar_planilla(uuid, text)
to authenticated;

revoke execute on function
  public.validar_bloque_horario(),
  public.impedir_cambio_planilla(),
  public.validar_bloque_resultado(),
  public.crear_usuario()
from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Permisos por tabla
-- ---------------------------------------------------------------------------

revoke all on
  public.usuario, public.planilla, public.bloque, public.asignacion,
  public.horario, public.seleccion, public.seleccion_horario, public.resultado
from anon;

-- Las selecciones se crean con unirse_asignacion; el encargado solo cambia el
-- máximo de ayudantías.
revoke insert, update on public.seleccion from authenticated;
grant update (cant_ayudantias) on public.seleccion to authenticated;

-- El perfil se crea al registrarse; el email lo maneja Supabase Auth.
revoke insert, delete, update on public.usuario from authenticated;
grant update (nombre) on public.usuario to authenticated;

-- ---------------------------------------------------------------------------
-- Seguridad a nivel de fila (RLS)
-- ---------------------------------------------------------------------------

alter table public.usuario enable row level security;
alter table public.planilla enable row level security;
alter table public.bloque enable row level security;
alter table public.asignacion enable row level security;
alter table public.horario enable row level security;
alter table public.seleccion enable row level security;
alter table public.seleccion_horario enable row level security;
alter table public.resultado enable row level security;

-- usuario: el propio, los participantes de mis asignaciones y los encargados
-- de las asignaciones en que participo.
create policy "usuario: ver" on public.usuario
for select to authenticated
using (
  id_usuario = (select auth.uid())
  or exists (
    select 1 from public.seleccion s
    where s.id_usuario = usuario.id_usuario and public.es_encargado(s.id_asignacion)
  )
  or exists (
    select 1 from public.asignacion a
    where a.id_usuario = usuario.id_usuario and public.es_participante(a.id_asignacion)
  )
);

create policy "usuario: editar el propio" on public.usuario
for update to authenticated
using (id_usuario = (select auth.uid()))
with check (id_usuario = (select auth.uid()));

-- planilla. Las condiciones directas van primero: la función no ve una fila
-- recién insertada en la misma sentencia (por ejemplo, con insert ... returning).
create policy "planilla: ver" on public.planilla
for select to authenticated
using (
  id_usuario is null
  or id_usuario = (select auth.uid())
  or public.puede_ver_planilla(id_planilla)
);

create policy "planilla: crear propias" on public.planilla
for insert to authenticated
with check (id_usuario = (select auth.uid()));

create policy "planilla: editar propias" on public.planilla
for update to authenticated
using (id_usuario = (select auth.uid()))
with check (id_usuario = (select auth.uid()));

create policy "planilla: borrar propias" on public.planilla
for delete to authenticated
using (id_usuario = (select auth.uid()));

-- bloque
create policy "bloque: ver" on public.bloque
for select to authenticated
using (public.puede_ver_planilla(id_planilla));

create policy "bloque: crear en planillas propias" on public.bloque
for insert to authenticated
with check (public.es_mi_planilla(id_planilla));

create policy "bloque: editar en planillas propias" on public.bloque
for update to authenticated
using (public.es_mi_planilla(id_planilla))
with check (public.es_mi_planilla(id_planilla));

create policy "bloque: borrar en planillas propias" on public.bloque
for delete to authenticated
using (public.es_mi_planilla(id_planilla));

-- asignacion
create policy "asignacion: ver" on public.asignacion
for select to authenticated
using (id_usuario = (select auth.uid()) or public.es_participante(id_asignacion));

create policy "asignacion: crear" on public.asignacion
for insert to authenticated
with check (
  id_usuario = (select auth.uid()) and public.puede_ver_planilla(id_planilla)
);

create policy "asignacion: editar" on public.asignacion
for update to authenticated
using (id_usuario = (select auth.uid()))
with check (
  id_usuario = (select auth.uid()) and public.puede_ver_planilla(id_planilla)
);

create policy "asignacion: borrar" on public.asignacion
for delete to authenticated
using (id_usuario = (select auth.uid()));

-- horario
create policy "horario: ver" on public.horario
for select to authenticated
using (public.es_encargado(id_asignacion) or public.es_participante(id_asignacion));

create policy "horario: crear" on public.horario
for insert to authenticated
with check (public.es_encargado(id_asignacion));

create policy "horario: editar" on public.horario
for update to authenticated
using (public.es_encargado(id_asignacion))
with check (public.es_encargado(id_asignacion));

create policy "horario: borrar" on public.horario
for delete to authenticated
using (public.es_encargado(id_asignacion));

-- seleccion
create policy "seleccion: ver" on public.seleccion
for select to authenticated
using (id_usuario = (select auth.uid()) or public.es_encargado(id_asignacion));

create policy "seleccion: cambiar máximo" on public.seleccion
for update to authenticated
using (public.es_encargado(id_asignacion))
with check (public.es_encargado(id_asignacion));

create policy "seleccion: salir o eliminar" on public.seleccion
for delete to authenticated
using (id_usuario = (select auth.uid()) or public.es_encargado(id_asignacion));

-- seleccion_horario
create policy "seleccion_horario: ver" on public.seleccion_horario
for select to authenticated
using (public.es_mi_seleccion(id_seleccion) or public.es_encargado(id_asignacion));

create policy "seleccion_horario: marcar" on public.seleccion_horario
for insert to authenticated
with check (public.es_mi_seleccion(id_seleccion));

create policy "seleccion_horario: desmarcar" on public.seleccion_horario
for delete to authenticated
using (public.es_mi_seleccion(id_seleccion));

-- resultado
create policy "resultado: ver" on public.resultado
for select to authenticated
using (public.es_encargado(id_asignacion) or public.es_participante(id_asignacion));

create policy "resultado: crear" on public.resultado
for insert to authenticated
with check (public.es_encargado(id_asignacion));

create policy "resultado: editar" on public.resultado
for update to authenticated
using (public.es_encargado(id_asignacion))
with check (public.es_encargado(id_asignacion));

create policy "resultado: borrar" on public.resultado
for delete to authenticated
using (public.es_encargado(id_asignacion));
