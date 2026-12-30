# Sistema de Asignación de Ayudantías

Proyecto para facilitar la asignación y coordinación de horarios de ayudantía al inicio de cada semestre.

- **Aplicación:** [asignaciondeayudantias.vercel.app](https://asignaciondeayudantias.vercel.app)
- **Guía de uso:** [wiki › Guía de uso](https://github.com/Aepuyao/Asignacion_de_Ayudantias/wiki/Guia-de-Uso)
- **Encuesta de opinión:** [formulario de Google](https://docs.google.com/forms/d/e/1FAIpQLSeRrOkQav1kaYvOokyofme5PNgLLKmJ-T3f8IvRQj9Llzy4vw/viewform) (menos de 2 minutos; cuéntanos qué te pareció la página)
- **Documentación técnica:** [wiki](https://github.com/Aepuyao/Asignacion_de_Ayudantias/wiki) (modelo de datos, algoritmo de asignación y diseño de interfaz)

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
- Recuperación de contraseña (B08): en ingreso, **¿Olvidaste tu contraseña?** lleva a `/recuperar`, que envía un enlace con Supabase Auth. El enlace se pide en flujo implícito para que sirva en cualquier dispositivo con la plantilla de correo por defecto: vuelve a `/auth/recuperar`, que lee la sesión del fragmento de la URL, la guarda y lleva a `/nueva-contrasena`. La respuesta es la misma exista o no la cuenta.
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
- Cada bloque muestra sus cupos y cuántos participantes lo marcaron (por ejemplo, "2 cupos · 3 postulantes"). Después de que el encargado guarda la asignación, los bloques en que el participante quedó dicen "Elegido" y se destacan con un contorno.
- También se pueden marcar bloques sin horario (con borde punteado): le dicen al encargado que la persona podría hacer ayudantía ahí si se necesita. Si el encargado agrega un horario a un bloque ya marcado, quienes lo marcaron quedan disponibles para el horario nuevo.
- En _Postulantes_, el encargado ve cuántos participantes respondieron, cuántos bloques marcó cada uno y cuándo, y define el máximo de ayudantías de cada participante (de 1 a 6).

### Guardar la asignación y cobertura (T13)

- La asignación se arma sola (ver _Asignación en línea_), así que no hay que generarla. En _Resultados_, el encargado la **guarda** cuando está conforme: desde ese momento los participantes ven sus horarios, y se descarga un **PDF** con los ayudantes de cada horario. Después sigue ajustándose sola sin quitarle ayudantías a nadie; **Guardar de nuevo** actualiza la fecha y vuelve a descargar el PDF.
- **Descargar PDF** está disponible siempre. El PDF ([src/lib/pdf/](src/lib/pdf/), con [@react-pdf/renderer](https://react-pdf.org)) trae la cobertura, una tabla por horario con los nombres de los ayudantes (marcando los ajustes manuales y los cupos sin cubrir) y la carga de cada ayudante. Antes de guardar dice "Tentativa". Se genera al pedirlo en `/asignaciones/ID/resultados/pdf`, solo para el encargado, y no se guarda en el servidor.
- _Horarios_ y _Resultados_ muestran la **cobertura**: porcentaje y barra de cupos cubiertos ("85 % · 17 de 20 cupos cubiertos"). Al llegar al 100 % aparece "Asignación completa". El porcentaje se redondea hacia abajo, así que nunca dice 100 % si falta un cupo.
- El panel indica cuándo se guardó y avisa si algún participante cambió su disponibilidad después. En la base de datos la fecha sigue siendo `asignacion.generada_en`.

### Resultados (T14)

- **Encargado:** la pestaña _Resultados_ muestra, por horario, quiénes quedaron, los cupos asignados y su estado. Los horarios sin cubrir se destacan en ámbar con cuántos cupos faltan, y al costado está la carga de cada ayudante respecto de su máximo. En celular se ve una tarjeta por horario.
- **Participante:** la pestaña _Tus ayudantías_ lista los horarios que le tocaron (solo ve los suyos) y ofrece escribirle al encargado si no puede en alguno.
- _Mis asignaciones_ indica en cada tarjeta si la asignación ya se guardó.

### Ajustes manuales (T15)

- En _Resultados_, cada horario tiene un botón **Ajustar** que abre un diálogo para quitar a quienes quedaron o agregar a otros participantes. Lo agregado queda marcado como manual y se mantiene cuando la asignación se recalcula.
- Quien se quita no vuelve a ese horario cuando la asignación se recalcula, salvo que el encargado lo agregue de nuevo.
- Al agregar se advierten los conflictos: tope con otro horario, horario no marcado como disponible, máximo de ayudantías alcanzado, persona quitada antes o cupos ya completos. Son solo avisos; lo único que se impide es poner a alguien en dos horarios del mismo bloque.

### Asignación en línea (T20–T22)

- La asignación se recalcula sola cada vez que alguien marca o desmarca un bloque, y cada vez que el encargado cambia horarios, cupos, máximos o ajustes. **Gana quien llega primero:** nadie pierde una ayudantía que ya tenía; a lo más se le cambia de horario dentro de lo que marcó para hacerle espacio a otra persona.
- La cobertura siempre es la máxima posible y la carga se reparte entre los ayudantes. El algoritmo es un flujo máximo sobre una red por niveles, resuelto con Dinic; la explicación está en la wiki ([Algoritmo de Asignación](https://github.com/Aepuyao/Asignacion_de_Ayudantias/wiki/Algoritmo-de-Asignacion)).
- Si dos personas guardan a la vez, la base de datos rechaza el cálculo viejo (versión de los resultados) y se repite con los datos nuevos.

### Vista del postulante (T21)

- Mientras marca su disponibilidad, el participante ve cuántas ayudantías se le pueden asignar ("Te podemos asignar 1 de 2 ayudantías"), sin decirle todavía en qué horarios.
- Si no alcanza para todas, se destacan en verde los bloques que le darían una más, incluidos los que funcionan porque otra persona se cambia de horario. También se destacan los bloques con horarios a los que les faltan ayudantes.
- Nunca se le bloquea: solo se le explica qué puede hacer.
- Los avisos aparecen en un panel con contador de nuevos. Al abrir uno, se destacan con contorno los bloques que pide y queda leído.

### Avisos automáticos (T24)

- El sistema intenta completar la asignación sin el encargado. Cuando los participantes que ya marcaron algo suman el **70% de los cupos totales** (contando el máximo de ayudantías de cada uno) y todavía faltan cupos, avisa por sí solo a quienes pueden ayudar.
- Cada aviso pide bloques que, si la persona marca cualquiera de ellos, cubren un cupo más sin que nadie pierda ayudantías. Eso incluye a quienes ya tienen horario y tendrían que cambiarse para dejarle el suyo a otra persona.
- Cada persona tiene a lo más un aviso del sistema. Se actualiza si cambian los bloques pedidos y desaparece cuando ya no hace falta: cupo cubierto o bloque marcado. Por ahora los avisos son solo dentro de la aplicación, sin correo.

### Reporte para completar la asignación (T25, T26)

- En _Resultados_, el encargado genera a pedido un reporte con tres secciones:
  1. **Diagnóstico:** horarios sin cubrir, con cuántos faltan y por qué, y ayudantes con menos ayudantías que su máximo, indicando quiénes no han marcado disponibilidad.
  2. **Planes con horarios predefinidos:** hasta 3 planes distintos que trasladan cupos entre los horarios del encargado.
  3. **Planes con horarios propuestos por los ayudantes:** hasta 3 planes que crean horarios en bloques sin horario que marcaron los ayudantes, y hasta 3 mixtos que combinan ambos.
- Cada plan traslada a la vez todos los cupos que puede y muestra los traslados, quiénes se mueven y la cobertura que logra. Si no alcanza para todo, indica cuántos cupos quedan sin cubrir. Ningún plan quita ayudantías ni asigna a alguien fuera de su disponibilidad.
- **Aplicar este plan** hace todos los traslados en una sola operación y recalcula la asignación. Si algo cambió desde que se generó el reporte, no se aplica nada y se pide generarlo de nuevo.
- El reporte también muestra cuántos avisos del sistema hay vigentes. Si la asignación está completa, lo indica y no muestra planes.

### Encuestas de disponibilidad para alumnos (B01)

- En _Mis encuestas_ (en la navegación), un ayudante crea una encuesta con nombre y planilla de bloques, la edita, la elimina y la cierra o vuelve a abrir. Cada encuesta tiene un enlace `/encuesta/CODIGO` con un botón para copiarlo; los códigos no se repiten con los de otras encuestas ni asignaciones.
- El alumno abre el enlace **sin cuenta**, escribe su nombre (hasta 60 caracteres), marca en la grilla los bloques en que puede. Cada cambio se guarda al instante (el nombre, al terminar de escribirlo); sin nombre no se guarda nada, pero lo marcado se mantiene. Si falla, lo marcado no se pierde y se puede reintentar.
- Desde el mismo navegador puede volver a cambiar o borrar su respuesta: el token queda en una cookie httpOnly limitada a la página de la encuesta. Si la encuesta está cerrada o no existe, ve un mensaje.
- El ayudante ve la lista de respuestas con el nombre, cuántos bloques marcó cada alumno y cuándo respondió, y puede borrar una respuesta. Los alumnos nunca ven las respuestas de otros.
- Cada encuesta acepta hasta 300 respuestas, para limitar el abuso del enlace público.

### Bloqueo de horarios del ayudante (B02)

- En la página de la encuesta, la sección _Mapa de disponibilidad_ muestra cuántos alumnos pueden en cada bloque. Con **Bloquear bloques**, el ayudante marca con clic o arrastre los bloques en que no puede; cada cambio se guarda al instante y, si falla, se deshace con un aviso.
- Antes de bloquear bloques que ya tienen votos, se advierte cuántos alumnos los marcaron. Esos votos no se borran: dejan de contar mientras el bloque esté bloqueado y vuelven a contar al desbloquearlo.
- El alumno ve los bloques bloqueados deshabilitados ("El ayudante no puede") y no los puede marcar, ni con clic, ni con arrastre, ni con teclado. La base de datos rechaza votos en bloques bloqueados y, al editar una respuesta, conserva los votos que el alumno tenía en bloques que después se bloquearon.

### Mapa de calor en tiempo real (B03)

- La sección _Mapa de disponibilidad_ de la encuesta muestra en cada bloque cuántos alumnos pueden (por ejemplo, "7 de 12") y un color cuya intensidad es proporcional a esa fracción, en cuatro niveles con leyenda. Los bloques sin votos se ven neutros y los bloqueados no muestran conteo ni color. El texto tiene contraste de al menos 4,5:1 en tema claro y oscuro.
- El ayudante elige un bloque para ver los nombres de quienes pueden y de quienes no.
- El alumno alterna entre _Mi respuesta_ y _Mapa de disponibilidad_; el mapa muestra solo cantidades, nunca nombres.
- **En vivo:** cuando cambia una respuesta, un bloqueo o el estado de la encuesta, un trigger avisa por Supabase Realtime (`realtime.send`) en el canal público `encuesta:CODIGO`. El aviso no trae datos: cada página vuelve a pedir al servidor lo que puede ver. Al conectarse o reconectarse también se recarga, para no perder cambios. La página indica si está conectada.
- Requiere que Supabase Realtime acepte canales públicos (_Realtime › Settings_, activado por defecto).

### Sugerencia de horarios (B04)

- Bajo el mapa, el ayudante ve _Sugerencias de horario_: elige 1 o 2 paralelos y cuántas sugerencias ver (por defecto 3, hasta 10).
- **Un paralelo:** los bloques con más alumnos disponibles, de mayor a menor. **Dos paralelos:** los pares de bloques que maximizan los alumnos que pueden ir a al menos uno. Un par nunca repite el bloque ni usa bloques que se topan, y los bloques bloqueados nunca se sugieren.
- En pares empatados se prefiere el que reparte mejor a los alumnos (menor diferencia entre quienes solo pueden en uno y quienes solo pueden en el otro); si sigue el empate, se ordena por día y hora.
- Cada sugerencia muestra los alumnos cubiertos ("11 de 12, 92 %") y quiénes no pueden ir. Al elegirla, sus bloques se destacan en el mapa.
- Se calculan en el navegador con los datos del mapa ([src/lib/encuestas/sugerencias.ts](src/lib/encuestas/sugerencias.ts)), así que se actualizan solas cuando llegan respuestas o cambian los bloqueos.

### Planillas propias (B05)

- En _Mis planillas_ (en la navegación), el usuario copia una planilla (la USM o una suya) con un nombre propio y la edita: le cambia el nombre, agrega bloques con **Agregar bloque** y, al hacer clic en un bloque, cambia su día, sus horas y su etiqueta, o lo borra. Las planillas propias aparecen al crear o editar una asignación o una encuesta, con un enlace para crear una.
- Dos bloques del mismo día no se pueden topar (bloques que solo se tocan, sí).
- Un bloque con horarios, de cualquier asignación, solo puede cambiar su etiqueta: no se mueve ni se borra. Si solo tiene disponibilidad marcada o votos de encuestas, se puede mover o borrar tras confirmar, indicando cuántas marcas y votos se afectan. Al borrarlo, también sale de los avisos que lo pedían.
- Una planilla se puede eliminar solo si ninguna asignación ni encuesta la usa, aunque sea de otra persona (un participante puede usar la planilla de la asignación a la que se unió).

### Detalle de cada postulante (B07)

- En _Postulantes_, el nombre de cada participante abre su detalle (`/asignaciones/ID/postulantes/SELECCION`): nombre, correo, máximo de ayudantías, fecha de su última respuesta y cuántas ayudantías tiene.
- Sus bloques se muestran en la grilla y en una lista ordenada por día y hora, cada uno una sola vez aunque tenga varios horarios. Se distinguen los bloques con horarios, los marcados sin horario ("si se necesita") y aquellos en que quedó asignado (tentativos antes de guardar la asignación, con los ajustes manuales indicados, incluso fuera de su disponibilidad).
- Si no ha respondido o desmarcó todo, se indica. El detalle es de solo lectura y se lee al cargar la página, así que muestra los cambios al volver a abrirlo.
- Solo lo ve el encargado: un participante que entra por la URL vuelve a su vista, y RLS no le entrega la disponibilidad de otros.

## Versiones

| Versión                                                                       | Fecha       | Contenido                                                                                                                                |
| ----------------------------------------------------------------------------- | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| [V1.0](https://github.com/Aepuyao/Asignacion_de_Ayudantias/releases/tag/V1.0) | 8 dic 2026  | Asignaciones, disponibilidad, generación, resultados y ajustes manuales (T01–T15)                                                        |
| [V1.1](https://github.com/Aepuyao/Asignacion_de_Ayudantias/releases/tag/V1.1) | 16 dic 2026 | Cambios según los profesores entrevistados: asignación en línea, vista del postulante, avisos automáticos y reporte con planes (T20–T26) |
| [V1.2](https://github.com/Aepuyao/Asignacion_de_Ayudantias/releases/tag/V1.2) | 27 dic 2026 | Encuestas para alumnos sin cuenta, bloqueo de bloques, mapa de calor en tiempo real y sugerencias de horario (B01–B04)                   |
| [V1.3](https://github.com/Aepuyao/Asignacion_de_Ayudantias/releases/tag/V1.3) | 28 dic 2026 | Planillas de bloques propias y detalle de cada postulante (B05, B07)                                                                     |
| [V1.4](https://github.com/Aepuyao/Asignacion_de_Ayudantias/releases/tag/V1.4) | 28 dic 2026 | Guardar la asignación con PDF e indicador de cobertura                                                                                   |

Pendiente: la validación con usuarios reales (T18). El perfil de usuario (B06) queda para la versión 3.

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

El esquema está en [supabase/migrations/](supabase/migrations/): tablas, reglas, funciones y políticas de acceso (RLS). Las tablas son `usuario`, `planilla`, `bloque`, `asignacion`, `horario`, `seleccion`, `seleccion_bloque` (disponibilidad por bloque), `seleccion_horario`, `resultado`, `exclusion` (quitas manuales), `aviso` (pedidos de disponibilidad, del encargado o del sistema), y `encuesta`, `respuesta`, `respuesta_bloque` y `encuesta_bloqueo` (encuestas para alumnos, B01 y B02). Los alumnos sin cuenta no acceden a las tablas: usan las funciones de encuestas de la tabla de abajo.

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

| Función                                                           | Qué hace                                                                                                |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `unirse_asignacion(codigo)`                                       | Une al usuario a una asignación con su código                                                           |
| `copiar_planilla(id_planilla, nombre?)`                           | Copia una planilla y sus bloques como planilla propia                                                   |
| `mis_planillas()`                                                 | Planillas propias con cuántos bloques tienen y cuántas asignaciones y encuestas las usan (B05)          |
| `uso_bloques(id_planilla)`                                        | Horarios, marcas de disponibilidad y votos de cada bloque de una planilla propia, solo cantidades (B05) |
| `marcar_bloques(id_asignacion, bloques, marcar)`                  | Marca o desmarca bloques completos en la disponibilidad del usuario                                     |
| `guardar_asignacion(id_asignacion, resultados)`                   | Reemplaza los resultados automáticos desde cero (la aplicación ya usa `guardar_en_linea`)               |
| `agregar_ayudante(id_horario, id_seleccion)`                      | Agrega a una persona a un horario como ajuste manual                                                    |
| `quitar_ayudante(id_horario, id_seleccion)`                       | Quita a una persona de un horario y evita que vuelva al recalcular                                      |
| `resumen_bloques(id_asignacion)`                                  | Cupos y cantidad de postulantes por bloque, sin revelar quiénes marcaron                                |
| `entrada_en_linea(id_asignacion)`                                 | Datos (solo ids) para recalcular la asignación en línea                                                 |
| `guardar_en_linea(id_asignacion, version, resultados, avisos)`    | Guarda la asignación en línea, si nadie guardó entremedio y es válida, junto con los avisos del sistema |
| `aplicar_plan(id_asignacion, traslados)`                          | Aplica un plan completo del reporte en una sola transacción (T26)                                       |
| `traspasar_cupo(desde, hacia)`                                    | Pasa un cupo de un horario a otro (T23; la usa `aplicar_plan`)                                          |
| `traspasar_a_bloque(desde, id_bloque)`                            | Crea un horario de un cupo en un bloque propuesto y resta uno al original (la usa `aplicar_plan`)       |
| `asignar_fuera_de_disponibilidad(id_horario, id_seleccion)`       | Asigna a una persona a un horario que no marcó, como ajuste manual (T23; la aplicación ya no la usa)    |
| `avisar_postulantes(id_asignacion, avisos, cambiar_plazo, plazo)` | Crea avisos del encargado y, si se pide, cambia el plazo (T23; la aplicación ya no la usa)              |
| `bajar_cupo(id_horario)`                                          | Quita un cupo a un horario (T23; la aplicación ya no la usa)                                            |
| `ver_encuesta(codigo, token)`                                     | Encuesta para el alumno: nombre, estado, bloques y su propia respuesta (sin sesión)                     |
| `responder_encuesta(codigo, token, nombre, bloques)`              | Crea o reemplaza la respuesta del alumno y devuelve su token (sin sesión)                               |
| `mapa_encuesta(codigo)`                                           | Total de respuestas y votos por bloque, sin bloqueados ni nombres (sin sesión, B03)                     |
| `borrar_respuesta_encuesta(codigo, token)`                        | El alumno borra su respuesta mientras la encuesta está abierta (sin sesión)                             |

## Integración continua y despliegue

- Cada pull request y cada cambio en `main` ejecutan lint, formato, tipos, pruebas y build con GitHub Actions ([ci.yml](.github/workflows/ci.yml)).
- Vercel publica automáticamente la rama `main` y crea una vista previa para cada pull request. Las mismas dos variables de `.env.example` deben estar en _Settings › Environment Variables_ del proyecto de Vercel.
- En Supabase, _Authentication › URL Configuration_ debe tener la URL de Vercel como _Site URL_ y `https://<dominio>/auth/confirmar` en _Redirect URLs_, para que funcione el enlace de confirmación de correo.
