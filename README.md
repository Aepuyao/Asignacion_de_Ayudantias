# Sistema de Asignación de Ayudantías

Proyecto para facilitar la asignación y coordinación de horarios de ayudantía al inicio de cada semestre.

## ¿De qué trata?

Por ahora el proyecto está en etapa de propuesta y busca resolver dos situaciones:

- **Asignación de ayudantes a paralelos:** el profesor define los horarios y cuántos ayudantes necesita en cada uno, los ayudantes marcan su disponibilidad y el sistema los asigna automáticamente, cubriendo la mayor cantidad posible de horarios.
- **Coordinación entre ayudante y alumnos:** una herramienta similar a [when2meet](https://www.when2meet.com/) para encontrar los horarios con mayor disponibilidad, con bloqueo de horarios del ayudante y planillas de bloques universitarios, como la de la USM.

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

El esquema está en [supabase/migrations/](supabase/migrations/): tablas, reglas, funciones y políticas de acceso (RLS). Las tablas son `usuario`, `planilla`, `bloque`, `asignacion`, `horario`, `seleccion`, `seleccion_horario` y `resultado`.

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

| Función                                 | Qué hace                                              |
| --------------------------------------- | ----------------------------------------------------- |
| `unirse_asignacion(codigo)`             | Une al usuario a una asignación con su código         |
| `copiar_planilla(id_planilla, nombre?)` | Copia una planilla y sus bloques como planilla propia |

## Integración continua y despliegue

- Cada pull request y cada cambio en `main` ejecutan lint, formato, tipos, pruebas y build con GitHub Actions ([ci.yml](.github/workflows/ci.yml)).
- Vercel publica automáticamente la rama `main` y crea una vista previa para cada pull request. Las mismas dos variables de `.env.example` deben estar en _Settings › Environment Variables_ del proyecto de Vercel.
- En Supabase, _Authentication › URL Configuration_ debe tener la URL de Vercel como _Site URL_ y `https://<dominio>/auth/confirmar` en _Redirect URLs_, para que funcione el enlace de confirmación de correo.

## Autor

Alonso Epuyao
