-- Mapa de calor en tiempo real (B03).
--
-- Los alumnos ven cuántos pueden en cada bloque, sin nombres. Cuando cambia
-- una respuesta, un bloqueo o el estado de la encuesta, la base de datos
-- avisa por Supabase Realtime en el canal público "encuesta:CODIGO". El
-- aviso no trae datos: cada página vuelve a pedir lo que puede ver (el
-- alumno, las cantidades con mapa_encuesta; el dueño, todo con su sesión).
-- Así el tiempo real no expone nada que no se pudiera leer de otra forma.

-- Cantidades del mapa para el alumno: total de respuestas y votos por
-- bloque, sin los bloques bloqueados. Null si el código no existe.
create function public.mapa_encuesta(p_codigo text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'total', (
      select count(*) from public.respuesta r where r.id_encuesta = e.id_encuesta
    ),
    'conteos', (
      select coalesce(jsonb_object_agg(c.id_bloque, c.n), '{}'::jsonb)
      from (
        select rb.id_bloque, count(*) as n
        from public.respuesta_bloque rb
        where rb.id_encuesta = e.id_encuesta
          and not exists (
            select 1 from public.encuesta_bloqueo eb
            where eb.id_encuesta = e.id_encuesta and eb.id_bloque = rb.id_bloque
          )
        group by rb.id_bloque
      ) c
    )
  )
  from public.encuesta e
  where e.codigo = upper(trim(p_codigo));
$$;

revoke execute on function public.mapa_encuesta(text) from public;
grant execute on function public.mapa_encuesta(text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Avisos de cambio por Realtime
-- ---------------------------------------------------------------------------

-- Avisa en el canal de la encuesta que algo cambió. Si Realtime falla, el
-- cambio igual se guarda: las páginas se ponen al día al reconectar.
create function public.avisar_cambio_encuesta()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_encuesta uuid;
  v_codigo text;
begin
  v_encuesta := case when tg_op = 'DELETE' then old.id_encuesta else new.id_encuesta end;
  -- Al borrar una encuesta, sus respuestas se borran después que ella: no
  -- hay a quién avisar.
  select codigo into v_codigo from public.encuesta where id_encuesta = v_encuesta;
  if v_codigo is not null then
    begin
      perform realtime.send('{}'::jsonb, 'cambio', 'encuesta:' || v_codigo, false);
    exception when others then
      null;
    end;
  end if;
  return null;
end;
$$;

revoke execute on function public.avisar_cambio_encuesta() from public, anon, authenticated;

-- responder_encuesta siempre crea o actualiza la fila de respuesta (cambia
-- respondida_en), así que basta con vigilar respuesta y no cada bloque.
create trigger respuesta_avisa_cambio
after insert or update or delete on public.respuesta
for each row execute function public.avisar_cambio_encuesta();

create trigger encuesta_bloqueo_avisa_cambio
after insert or delete on public.encuesta_bloqueo
for each row execute function public.avisar_cambio_encuesta();

create trigger encuesta_avisa_cambio
after update of nombre, abierta on public.encuesta
for each row execute function public.avisar_cambio_encuesta();
