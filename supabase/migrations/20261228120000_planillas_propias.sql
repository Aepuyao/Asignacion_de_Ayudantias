-- Planillas de bloques propias (B05).
--
-- El encargado copia una planilla con copiar_planilla y edita sus bloques.
-- RLS ya permite crear, editar y borrar bloques de planillas propias; esta
-- migración agrega las reglas que protegen lo que ya usa esos bloques:
--
-- - Dos bloques del mismo día no se pueden topar.
-- - Un bloque con horarios (de cualquier asignación) solo puede cambiar su
--   etiqueta: ni día, ni horas, ni borrarse.
-- - Al borrar un bloque, sale de los avisos que lo pedían.
--
-- Una planilla puede usarla también alguien que no es su dueño (por ejemplo,
-- un participante que creó su propia asignación con ella), así que las reglas
-- y los conteos miran todos los usos, no solo los que el dueño puede leer.

-- ---------------------------------------------------------------------------
-- Reglas de los bloques
-- ---------------------------------------------------------------------------

-- Valida un bloque nuevo o editado: no cambia de planilla, no se topa con
-- otro del mismo día y, si tiene horarios, solo cambia su etiqueta.
-- Security definer: los horarios pueden ser de asignaciones ajenas.
create function public.validar_bloque()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if new.id_planilla is distinct from old.id_planilla then
      raise exception 'Un bloque no puede cambiar de planilla';
    end if;

    if (new.dia, new.hora_inicio, new.hora_termino)
         is distinct from (old.dia, old.hora_inicio, old.hora_termino)
       and exists (select 1 from public.horario where id_bloque = old.id_bloque) then
      raise exception 'El bloque tiene horarios; solo se puede cambiar su etiqueta';
    end if;
  end if;

  -- Bloquear la planilla evita que dos cambios simultáneos creen un tope.
  perform 1 from public.planilla where id_planilla = new.id_planilla for update;

  if exists (
    select 1 from public.bloque b
    where b.id_planilla = new.id_planilla
      and b.dia = new.dia
      and b.id_bloque <> new.id_bloque
      and b.hora_inicio < new.hora_termino
      and new.hora_inicio < b.hora_termino
  ) then
    raise exception 'El bloque se topa con otro bloque del mismo día';
  end if;

  return new;
end;
$$;

create trigger bloque_valido
before insert or update on public.bloque
for each row execute function public.validar_bloque();

-- Un bloque con horarios no se borra. La clave foránea de horario ya lo
-- impide; este trigger da un mensaje que la aplicación puede mostrar. Si el
-- bloque se borra porque se borró su planilla (por ejemplo, al borrar una
-- cuenta), no interviene: deciden las claves foráneas.
create function public.impedir_borrar_bloque_con_horarios()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.planilla where id_planilla = old.id_planilla) then
    return old;
  end if;
  if exists (select 1 from public.horario where id_bloque = old.id_bloque) then
    raise exception 'El bloque tiene horarios; no se puede borrar';
  end if;
  return old;
end;
$$;

create trigger bloque_sin_horarios_al_borrar
before delete on public.bloque
for each row execute function public.impedir_borrar_bloque_con_horarios();

-- Al borrar un bloque, sale de los avisos que lo pedían; un aviso que solo
-- pedía ese bloque se borra. La disponibilidad, los votos y los bloqueos de
-- encuesta se borran solos por sus claves foráneas.
create function public.quitar_bloque_de_avisos()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.aviso
  where old.id_bloque = any (bloques)
    and cardinality(array_remove(bloques, old.id_bloque)) = 0;

  update public.aviso
  set bloques = array_remove(bloques, old.id_bloque)
  where old.id_bloque = any (bloques);

  return old;
end;
$$;

create trigger bloque_fuera_de_avisos
after delete on public.bloque
for each row execute function public.quitar_bloque_de_avisos();

-- Una planilla que usa alguna asignación o encuesta no se borra. Las claves
-- foráneas ya lo impiden, pero el borrado en cascada de sus bloques fallaría
-- antes con un mensaje sobre bloques; este da uno sobre la planilla. Al
-- borrar la cuenta del dueño no interviene: sus asignaciones y encuestas se
-- borran en la misma operación y las claves foráneas revisan el resto.
create function public.impedir_borrar_planilla_en_uso()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.usuario where id_usuario = old.id_usuario) then
    return old;
  end if;
  if exists (select 1 from public.asignacion where id_planilla = old.id_planilla)
     or exists (select 1 from public.encuesta where id_planilla = old.id_planilla) then
    raise exception 'La planilla está en uso; no se puede borrar';
  end if;
  return old;
end;
$$;

create trigger planilla_sin_uso_al_borrar
before delete on public.planilla
for each row execute function public.impedir_borrar_planilla_en_uso();

revoke execute on function
  public.validar_bloque(),
  public.impedir_borrar_bloque_con_horarios(),
  public.quitar_bloque_de_avisos(),
  public.impedir_borrar_planilla_en_uso()
from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Funciones para la aplicación
-- ---------------------------------------------------------------------------

-- Planillas propias del usuario, con cuántos bloques tienen y cuántas
-- asignaciones y encuestas las usan (de cualquier usuario: una planilla en
-- uso no se puede borrar).
create function public.mis_planillas()
returns table (
  id_planilla uuid,
  nombre text,
  bloques integer,
  asignaciones integer,
  encuestas integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    p.id_planilla,
    p.nombre,
    (select count(*)::integer from public.bloque b where b.id_planilla = p.id_planilla),
    (select count(*)::integer from public.asignacion a where a.id_planilla = p.id_planilla),
    (select count(*)::integer from public.encuesta e where e.id_planilla = p.id_planilla)
  from public.planilla p
  where p.id_usuario = (select auth.uid())
  order by p.nombre;
$$;

-- Uso de cada bloque de una planilla propia: horarios, marcas de
-- disponibilidad y votos de encuestas. Solo cantidades, sin decir de quién.
-- Vacío si la planilla no es del usuario.
create function public.uso_bloques(p_planilla uuid)
returns table (
  id_bloque uuid,
  horarios integer,
  marcas integer,
  votos integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    b.id_bloque,
    (select count(*)::integer from public.horario h where h.id_bloque = b.id_bloque),
    (select count(*)::integer from public.seleccion_bloque s where s.id_bloque = b.id_bloque),
    (select count(*)::integer from public.respuesta_bloque r where r.id_bloque = b.id_bloque)
  from public.bloque b
  where b.id_planilla = p_planilla
    and public.es_mi_planilla(p_planilla);
$$;

revoke execute on function public.mis_planillas(), public.uso_bloques(uuid)
from public, anon;
grant execute on function public.mis_planillas(), public.uso_bloques(uuid)
to authenticated;
