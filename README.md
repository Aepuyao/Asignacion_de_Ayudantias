# Sistema de Asignación de Ayudantías

Proyecto para facilitar la asignación y coordinación de horarios de ayudantía al inicio de cada semestre.

## ¿De qué trata?

El proyecto busca resolver dos situaciones:

- **Asignación de ayudantes a paralelos:** el profesor define los horarios y cuántos ayudantes necesita en cada uno, los ayudantes marcan su disponibilidad y el sistema los asigna automáticamente, cubriendo la mayor cantidad posible de horarios.
- **Coordinación entre ayudante y alumnos:** una herramienta similar a [when2meet](https://www.when2meet.com/) para encontrar los horarios con mayor disponibilidad, con bloqueo de horarios del ayudante y planillas de bloques universitarios, como la de la USM.

## Equipo de Desarrollo

| Integrante        | Rol                    | Contacto                                                                                                                                                                                                                                                                                       |
| :---------------- | :--------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Alonso Epuyao** | Arquitectura & Backend | [![GitHub](https://img.shields.io/badge/GitHub-181717?style=flat&logo=github&logoColor=white)](https://github.com/Aepuyao) [![LinkedIn](https://img.shields.io/badge/LinkedIn-0A66C2?style=flat&logo=linkedin&logoColor=white)](https://www.linkedin.com/in/alonso-epuyao-islas-915a03225/)    |
| **Iván Órdenes**  | Frontend & Testing     | [![GitHub](https://img.shields.io/badge/GitHub-181717?style=flat&logo=github&logoColor=white)](https://github.com/IvanOrdenesGuzman) [![LinkedIn](https://img.shields.io/badge/LinkedIn-0A66C2?style=flat&logo=linkedin&logoColor=white)](https://www.linkedin.com/in/iv%C3%A1n-%C3%B3rdenes/) |

## Funcionalidades implementadas

Los roles dependen de cada asignación: quien la crea es su **encargado** y quien se une con el código es **participante**. Una misma cuenta puede ser encargado de una asignación y participante de otra.

### Inicio de sesión y roles (T06)

- Registro con nombre, correo y contraseña (mínimo 8 caracteres), ingreso y cierre de sesión con Supabase Auth. Si el proyecto de Supabase exige confirmar el correo, el enlace del correo vuelve a `/auth/confirmar`.
- Sin sesión, las páginas privadas redirigen a `/ingreso` y, después de ingresar, se vuelve a la página pedida. Con sesión, inicio, ingreso y registro llevan a _Mis asignaciones_ ([src/proxy.ts](src/proxy.ts)).
- Cada usuario ve solo lo que le corresponde: las consultas usan su sesión y las políticas RLS de la base de datos filtran por rol.
- Si la cuenta se borra mientras la sesión sigue abierta, la sesión se cierra (`/auth/salir`) y se vuelve a ingreso con un aviso, en vez de mostrar un error 404.
- Selector de tema claro u oscuro; por defecto sigue la preferencia del sistema.

### Asignaciones e invitaciones (T07)

- _Mis asignaciones_ lista las asignaciones del usuario con la etiqueta de su rol.
- El encargado crea una asignación (nombre y planilla de bloques), la edita y la elimina. La planilla no se puede cambiar si la asignación ya tiene horarios.
- Para invitar, el encargado comparte el código de 8 caracteres o el enlace `/unirse/CODIGO`. Quien abre el enlace sin sesión pasa por ingreso o registro y vuelve a la invitación.
- El encargado puede quitar participantes y el participante puede salir de la asignación, con un diálogo de confirmación.
- Quien ya no tiene acceso a una asignación (por ejemplo, porque lo quitaron) vuelve a _Mis asignaciones_ al abrir cualquiera de sus páginas, en vez de ver un error 404. Un participante que abre una página del encargado vuelve a la vista de la asignación.

### Grilla horaria (T08)

Componente reutilizable con CSS Grid ([src/components/grilla-horaria.tsx](src/components/grilla-horaria.tsx)) que dibuja los bloques de una planilla, con los bloques libres (como el 7-8 de martes y jueves en la USM).

- **Modo selección:** clic para marcar o desmarcar; con mouse, arrastrar marca un rectángulo completo.
- **Modo activación:** cada bloque es un botón (lo usa la pestaña Horarios).
- Estados de bloque: normal, marcado, atenuado o deshabilitado, suficiente (verde) y aviso (ámbar), con leyenda.
- En celular muestra un día a la vez; con teclado, las flechas mueven el foco.
- En desarrollo, `/demo/grilla` muestra el componente con la planilla USM.

### Horarios y cupos (T09)

- La asignación del encargado tiene las pestañas **Horarios** y **Postulantes** (participantes e invitación).
- En _Horarios_, al hacer clic en un bloque se abre su panel para agregar, editar y eliminar horarios, cada uno con una etiqueta opcional (por ejemplo, "Paralelo 1") y de 1 a 20 ayudantes. Los cambios se guardan al instante.
- Cada bloque muestra sus horarios y cupos, en verde si quienes marcaron el bloque alcanzan para todos sus cupos y en ámbar si faltan.

### Disponibilidad (T11)

- El participante marca en la grilla los bloques en que puede hacer ayudantía; marcar un bloque lo deja disponible para todos sus horarios. Cada cambio se guarda al instante y, si falla, se deshace con un aviso.
- Cada bloque muestra sus cupos y cuántos participantes lo marcaron (por ejemplo, "2 cupos · 3 postulantes"). Después de generar, los bloques en que el participante quedó dicen "Elegido" y se destacan con un contorno.
- Los bloques sin horarios aparecen atenuados y no se pueden marcar. Si el encargado agrega un horario a un bloque ya marcado, quienes lo marcaron quedan disponibles también para el horario nuevo.
- En _Postulantes_, el encargado ve cuántos participantes respondieron, cuántos bloques marcó cada uno y cuándo, y define el máximo de ayudantías de cada participante (de 1 a 6).

### Generar la asignación (T13)

- En la pestaña _Horarios_, el encargado genera la asignación con un clic: se ejecuta el algoritmo de flujo máximo de costo mínimo con los horarios, la disponibilidad y el máximo de ayudantías de cada participante, y el resultado se guarda.
- Solo el encargado puede generarla. Volver a generar pide confirmación, recalcula los cupos automáticos y mantiene los ajustes manuales, que el algoritmo recibe como asignaciones fijas.
- El panel muestra los cupos cubiertos, cuándo se generó y avisa si algún participante cambió su disponibilidad después.

### Resultados (T14)

- **Encargado:** la pestaña _Resultados_ muestra, por horario, quiénes quedaron, los cupos asignados y su estado. Los horarios sin cubrir se destacan en ámbar con cuántos cupos faltan, y al costado está la carga de cada ayudante respecto de su máximo. En celular se ve una tarjeta por horario.
- **Participante:** la pestaña _Tus ayudantías_ lista los horarios que le tocaron (solo ve los suyos) y ofrece escribirle al encargado si no puede en alguno.
- _Mis asignaciones_ indica en cada tarjeta si la asignación ya se generó.

### Ajustes manuales (T15)

- En _Resultados_, cada horario tiene un botón **Ajustar** que abre un diálogo para quitar a quienes quedaron o agregar a otros participantes. Lo agregado queda marcado como manual y se mantiene al regenerar.
- Quien se quita no vuelve a ese horario al regenerar, salvo que el encargado lo agregue de nuevo.
- Al agregar se advierten los conflictos: tope con otro horario, horario no marcado como disponible, máximo de ayudantías alcanzado, persona quitada antes o cupos ya completos. Son solo avisos; lo único que se impide es poner a alguien en dos horarios del mismo bloque.

## Herramientas

Stack seleccionado para construir una aplicación atractiva, rápida y dinámica:

| Área                       | Herramienta                                                                  | Uso                                                    |
| -------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------ |
| Framework                  | [Next.js 16](https://nextjs.org) (React) y TypeScript                        | Interfaz y servidor en un mismo proyecto               |
| Estilos y componentes      | [Tailwind CSS](https://tailwindcss.com) y [shadcn/ui](https://ui.shadcn.com) | Diseño base personalizable                             |
| Animaciones                | [Motion](https://motion.dev)                                                 | Transiciones fluidas                                   |
| Datos y usuarios           | [Supabase](https://supabase.com)                                             | PostgreSQL, autenticación y tiempo real                |
| Calendario y mapa de calor | Componente propio con CSS Grid                                               | Bloques horarios, selección y bloqueos                 |
| Asignación de ayudantes    | Algoritmo de flujo máximo en TypeScript                                      | Cubrir la mayor cantidad de cupos según disponibilidad |
| Pruebas                    | [Vitest](https://vitest.dev) y [Playwright](https://playwright.dev)          | Pruebas del algoritmo y de los flujos completos        |
| Despliegue                 | [Vercel](https://vercel.com)                                                 | Publicación automática desde GitHub                    |
| Gestión y diseño           | GitHub Projects y [Figma](https://figma.com)                                 | Tareas y bocetos                                       |

## Cómo ejecutarlo

Requisitos: [Node.js](https://nodejs.org) 20.9 o superior y npm.

```bash
npm install
cp .env.example .env.local   # y completa los valores de Supabase
npm run dev
```

`.env.local` necesita `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Están en el panel de Supabase, en _Project Settings › API Keys_ (o en `npx supabase status` si usas Supabase local).

La aplicación queda en [http://localhost:3000](http://localhost:3000).

| Comando                | Qué hace                                      |
| ---------------------- | --------------------------------------------- |
| `npm run dev`          | Servidor de desarrollo con recarga automática |
| `npm run build`        | Compila la versión de producción              |
| `npm run start`        | Sirve la versión compilada                    |
| `npm run lint`         | Revisa el código con ESLint                   |
| `npm run format`       | Formatea el código con Prettier               |
| `npm run format:check` | Verifica el formato sin modificar archivos    |
| `npm run typecheck`    | Genera los tipos de rutas y revisa TypeScript |
| `npm test`             | Ejecuta las pruebas con Vitest                |

Para agregar componentes de shadcn/ui: `npx shadcn@latest add <componente>`.

## Base de datos

El esquema está en [supabase/migrations/](supabase/migrations/): tablas, reglas, funciones y políticas de acceso (RLS). Las tablas son `usuario`, `planilla`, `bloque`, `asignacion`, `horario`, `seleccion`, `seleccion_bloque` (disponibilidad por bloque), `seleccion_horario`, `resultado`, `exclusion` (quitas manuales) y `aviso` (pedidos de disponibilidad).

La planilla predefinida **USM** (id `00000000-0000-4000-8000-000000000001`) trae los bloques de lunes a viernes, de 1-2 a 15-16, sin el bloque 7-8 los martes y jueves.

Para aplicarlo al proyecto de Supabase:

```bash
npx supabase login
npx supabase link --project-ref <id-del-proyecto>
npx supabase db push --remote
```

El id del proyecto aparece en la URL del panel de Supabase (`supabase.com/dashboard/project/<id>`).

[supabase/seed.sql](supabase/seed.sql) tiene datos de ejemplo **solo para desarrollo local** (`npx supabase start` y `npx supabase db reset`, que requieren Docker). Crea tres cuentas con la contraseña `ayudantias123` y una asignación con el código `DEMO2026`. No lo ejecutes en producción.

Funciones disponibles para la aplicación:

| Función                                                           | Qué hace                                                                                  |
| ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `unirse_asignacion(codigo)`                                       | Une al usuario a una asignación con su código                                             |
| `copiar_planilla(id_planilla, nombre?)`                           | Copia una planilla y sus bloques como planilla propia                                     |
| `marcar_bloques(id_asignacion, bloques, marcar)`                  | Marca o desmarca bloques completos en la disponibilidad del usuario                       |
| `guardar_asignacion(id_asignacion, resultados)`                   | Reemplaza los resultados automáticos desde cero (la aplicación ya usa `guardar_en_linea`) |
| `agregar_ayudante(id_horario, id_seleccion)`                      | Agrega a una persona a un horario como ajuste manual                                      |
| `quitar_ayudante(id_horario, id_seleccion)`                       | Quita a una persona de un horario y evita que vuelva al regenerar                         |
| `resumen_bloques(id_asignacion)`                                  | Cupos y cantidad de postulantes por bloque, sin revelar quiénes marcaron                  |
| `entrada_en_linea(id_asignacion)`                                 | Datos (solo ids) para recalcular la asignación en línea                                   |
| `guardar_en_linea(id_asignacion, version, resultados)`            | Guarda la asignación en línea si nadie guardó entremedio y es válida                      |
| `traspasar_cupo(desde, hacia)`                                    | Pasa un cupo de un horario a otro (propuestas, T23)                                       |
| `traspasar_a_bloque(desde, id_bloque)`                            | Crea un horario de un cupo en un bloque propuesto y resta uno al original                 |
| `asignar_fuera_de_disponibilidad(id_horario, id_seleccion)`       | Asigna a una persona a un horario que no marcó, como ajuste manual                        |
| `avisar_postulantes(id_asignacion, avisos, cambiar_plazo, plazo)` | Crea avisos y, si se pide, cambia el plazo                                                |
| `bajar_cupo(id_horario)`                                          | Quita un cupo a un horario                                                                |

## Integración continua y despliegue

- Cada pull request y cada cambio en `main` ejecutan lint, formato, tipos, pruebas y build con GitHub Actions ([ci.yml](.github/workflows/ci.yml)).
- Vercel publica automáticamente la rama `main` y crea una vista previa para cada pull request. Las mismas dos variables de `.env.example` deben estar en _Settings › Environment Variables_ del proyecto de Vercel.
- En Supabase, _Authentication › URL Configuration_ debe tener la URL de Vercel como _Site URL_ y `https://<dominio>/auth/confirmar` en _Redirect URLs_, para que funcione el enlace de confirmación de correo.
