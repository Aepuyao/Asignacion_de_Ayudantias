-- Datos de ejemplo SOLO para desarrollo local (supabase db reset).
-- No ejecutar en el proyecto de producción: crea cuentas con contraseña fija.
--
-- Cuentas (contraseña: ayudantias123):
--   encargada@ejemplo.cl  encargada de la asignación de ejemplo
--   ayudante1@ejemplo.cl  participante con 2 horarios marcados y un bloque
--                         sin horario propuesto (viernes 09:00)
--   ayudante2@ejemplo.cl  participante con 3 horarios marcados

-- Cuentas de Auth. El trigger al_crear_cuenta crea las filas de usuario.
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change, email_change_token_new
)
select
  '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated',
  u.email, extensions.crypt('ayudantias123', extensions.gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}', jsonb_build_object('nombre', u.nombre),
  now(), now(), '', '', '', ''
from (values
  ('11111111-1111-1111-1111-111111111111'::uuid, 'encargada@ejemplo.cl', 'Carla Encargada'),
  ('22222222-2222-2222-2222-222222222222'::uuid, 'ayudante1@ejemplo.cl', 'Pedro Ayudante'),
  ('33333333-3333-3333-3333-333333333333'::uuid, 'ayudante2@ejemplo.cl', 'Sofía Ayudante')
) as u (id, email, nombre);

insert into auth.identities (
  id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at
)
select
  gen_random_uuid(), id, id::text, 'email',
  jsonb_build_object('sub', id::text, 'email', email, 'email_verified', true),
  now(), now(), now()
from auth.users
where email like '%@ejemplo.cl';

-- Planilla predefinida de ejemplo (la planilla USM real se carga en T05).
insert into public.planilla (id_planilla, id_usuario, nombre)
values ('aaaaaaaa-0000-0000-0000-000000000001', null, 'Ejemplo de desarrollo');

-- Tres bloques por día, de lunes a viernes.
insert into public.bloque (id_planilla, dia, hora_inicio, hora_termino)
select 'aaaaaaaa-0000-0000-0000-000000000001', d, b.inicio, b.termino
from generate_series(1, 5) as d
cross join (values
  ('09:00'::time, '10:30'::time),
  ('10:45'::time, '12:15'::time),
  ('14:00'::time, '15:30'::time)
) as b (inicio, termino);

-- Asignación de ejemplo con código fijo.
insert into public.asignacion (id_asignacion, id_usuario, id_planilla, nombre, codigo)
values (
  'bbbbbbbb-0000-0000-0000-000000000001',
  '11111111-1111-1111-1111-111111111111',
  'aaaaaaaa-0000-0000-0000-000000000001',
  'Programación (ejemplo)',
  'DEMO2026'
);

-- Cuatro horarios: lunes y miércoles a las 09:00, jueves a las 14:00 (dos
-- horarios en el mismo bloque, distinguidos por etiqueta).
insert into public.horario (id_horario, id_asignacion, id_bloque, etiqueta, cant_ayudantes)
select h.id, 'bbbbbbbb-0000-0000-0000-000000000001', b.id_bloque, h.etiqueta, h.cant
from (values
  ('cccccccc-0000-0000-0000-000000000001'::uuid, 1, '09:00'::time, null, 1),
  ('cccccccc-0000-0000-0000-000000000002'::uuid, 3, '09:00'::time, null, 2),
  ('cccccccc-0000-0000-0000-000000000003'::uuid, 4, '14:00'::time, 'Paralelo 1', 1),
  ('cccccccc-0000-0000-0000-000000000004'::uuid, 4, '14:00'::time, 'Paralelo 2', 1)
) as h (id, dia, inicio, etiqueta, cant)
join public.bloque b
  on b.id_planilla = 'aaaaaaaa-0000-0000-0000-000000000001'
 and b.dia = h.dia
 and b.hora_inicio = h.inicio;

-- Los dos ayudantes se unieron con el código. El segundo puede recibir 2.
insert into public.seleccion (id_seleccion, id_usuario, id_asignacion, cant_ayudantias)
values
  ('dddddddd-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'bbbbbbbb-0000-0000-0000-000000000001', 1),
  ('dddddddd-0000-0000-0000-000000000002', '33333333-3333-3333-3333-333333333333', 'bbbbbbbb-0000-0000-0000-000000000001', 2);

insert into public.seleccion_horario (id_seleccion, id_horario, id_asignacion)
values
  ('dddddddd-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000001'),
  ('dddddddd-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000003', 'bbbbbbbb-0000-0000-0000-000000000001'),
  ('dddddddd-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000004', 'bbbbbbbb-0000-0000-0000-000000000001'),
  ('dddddddd-0000-0000-0000-000000000002', 'cccccccc-0000-0000-0000-000000000002', 'bbbbbbbb-0000-0000-0000-000000000001'),
  ('dddddddd-0000-0000-0000-000000000002', 'cccccccc-0000-0000-0000-000000000003', 'bbbbbbbb-0000-0000-0000-000000000001'),
  ('dddddddd-0000-0000-0000-000000000002', 'cccccccc-0000-0000-0000-000000000004', 'bbbbbbbb-0000-0000-0000-000000000001');

-- Los mismos bloques en seleccion_bloque, más uno sin horario (viernes a las
-- 09:00) que el primer ayudante propone por si se necesita.
insert into public.seleccion_bloque (id_seleccion, id_bloque, id_asignacion)
select distinct sh.id_seleccion, h.id_bloque, sh.id_asignacion
from public.seleccion_horario sh
join public.horario h on h.id_horario = sh.id_horario
where sh.id_asignacion = 'bbbbbbbb-0000-0000-0000-000000000001';

insert into public.seleccion_bloque (id_seleccion, id_bloque, id_asignacion)
select 'dddddddd-0000-0000-0000-000000000001', b.id_bloque, 'bbbbbbbb-0000-0000-0000-000000000001'
from public.bloque b
where b.id_planilla = 'aaaaaaaa-0000-0000-0000-000000000001'
  and b.dia = 5
  and b.hora_inicio = '09:00';

-- Plazo para registrar disponibilidad: una semana desde que se cargan los datos.
update public.asignacion set plazo = now() + interval '7 days'
where id_asignacion = 'bbbbbbbb-0000-0000-0000-000000000001';

-- Ambos ayudantes ya respondieron.
update public.seleccion set disponibilidad_en = now()
where id_asignacion = 'bbbbbbbb-0000-0000-0000-000000000001';
