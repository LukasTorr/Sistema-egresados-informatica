# Instrucciones para trabajar en este repositorio

## Propósito y stack

Aplicación para el seguimiento de egresados del Departamento de Ingeniería en Computación e Informática (ICCI). Está dividida en dos proyectos independientes:

- **Backend:** API REST con NestJS 11 y TypeScript 5.8, Prisma ORM 6.19 y MySQL. Usa JWT, `class-validator`/`class-transformer` y Swagger.
- **Frontend:** Angular 19.2 y TypeScript 5.7, componentes standalone, Angular Router, formularios reactivos y RxJS.
- **Herramientas adicionales:** Node.js 20 o superior para el backend; Nodemailer para correo SMTP; `csv-parse` para carga de egresados. No hay manifiesto npm en la raíz.

El backend expone la API bajo `/api` y Swagger en `/docs` (por defecto, `http://localhost:3000/docs`). El frontend corre normalmente en `http://localhost:4200` y apunta a `http://localhost:3000/api`.

## Instalar, configurar, ejecutar y probar

Se requiere Node.js/npm y un servidor MySQL 8 accesible. No se encontró `docker-compose`, `compose.yaml`, `Makefile` ni scripts npm de raíz; inicia y configura MySQL por separado.

### Backend

```bash
cd backend
npm install
```

`npm install` ejecuta `postinstall`, que genera el cliente Prisma. Crea `backend/.env` a partir de `.env.example` y ajusta, como mínimo, `DATABASE_URL` y `JWT_SECRET`. La base `sistema_egresados` debe existir antes de migrar; el ejemplo usa MySQL local y credenciales `root`.

```bash
npx prisma migrate dev
npm run prisma:seed
npm run start:dev
```

El seed crea las especialidades iniciales y la cuenta administradora; correo y contraseña se controlan con `ADMIN_CORREO` y `ADMIN_CONTRASENA` (los valores de ejemplo son `admin@icci.cl` y `Admin1234`). No reutilices esas credenciales en producción.

Para poblar datos ficticios del panel sin alterar el seed base, ejecuta `npm run prisma:seed:demo` después del seed normal. El script crea egresados, situaciones laborales, actividades, asistencias, informes y encuestas con marca DEMO; se puede repetir y rechaza colisiones de RUT/códigos de actividad. No se debe ejecutar sobre producción.

Scripts definidos en `backend/package.json`:

| Comando | Uso |
| --- | --- |
| `npm run start:dev` | Servidor de desarrollo con recarga |
| `npm run build` | Compilar con Nest CLI |
| `npm run start:prod` | Ejecutar `dist/main` después de compilar |
| `npm run prisma:generate` | Generar cliente Prisma |
| `npm run prisma:migrate` | `prisma migrate dev` |
| `npm run prisma:seed` | Ejecutar el seed |
| `npm run prisma:seed:demo` | Cargar datos ficticios para demostración (requiere el seed base; no usar en producción) |
| `npm run prisma:studio` | Abrir Prisma Studio |

Para una base ya provisionada en despliegue, aplica migraciones versionadas con `npx prisma migrate deploy`. `migrate dev` y `migrate reset` son para desarrollo; `reset` elimina los datos.

Variables de entorno principales (ver `.env.example`): `DATABASE_URL`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `PORT`, `ADMIN_CORREO`, `ADMIN_CONTRASENA`, `SMTP_HOST`, `SMTP_PUERTO`, `SMTP_SEGURO`, `SMTP_USUARIO`, `SMTP_CONTRASENA`, `SMTP_REMITENTE`, `URL_FRONTEND`, `CARPETA_ARCHIVOS` y `CORS_ORIGEN`. Sin `SMTP_HOST`, correo queda desactivado; `CORS_ORIGEN` vacío permite cualquier origen.

### Frontend

En una terminal aparte:

```bash
cd frontend
npm install
npm start
```

Scripts definidos en `frontend/package.json`:

| Comando | Uso |
| --- | --- |
| `npm start` | Servidor Angular de desarrollo |
| `npm run build` | Build Angular (configuración de producción por defecto) |
| `npm run watch` | Build continuo para desarrollo |
| `npm test` | Pruebas unitarias con Karma/Jasmine |

No hay script de pruebas para el backend. El frontend contiene solo `app.component.spec.ts` en el inventario actual; no se encontró configuración o suite e2e.

## Mapa de carpetas

### Raíz

- `README.md`: orientación y comandos generales; algunas secciones funcionales están desactualizadas frente al código. Para tareas nuevas, confirma primero los módulos, rutas, esquema y scripts actuales.
- `.github/copilot-instructions.md`: estas convenciones para asistentes de código.
- `backend/` y `frontend/`: proyectos npm separados, cada uno con su lockfile.

### Backend (`backend/`)

- `src/main.ts`: bootstrap HTTP; prefijo `/api`, CORS, pipes, filtro global y Swagger.
- `src/app.module.ts`: registro de módulos y guards globales JWT/roles.
- `src/auth/`: inicio de sesión, perfil, cambio y recuperación de contraseña; DTOs y guards.
- `src/usuarios/`: cuentas y funcionarios.
- `src/egresados/`: registro, perfil/directorio, contactos, situación laboral, historial y carga CSV (`carga-masiva.*`).
- `src/especialidades/`: catálogo de especialidades.
- `src/comunicaciones/`: publicaciones, destinatarios y canales portal/correo.
- `src/correo/`: servicio SMTP reutilizado para accesos, recuperación y comunicaciones.
- `src/ofertas/`: publicación y consulta de ofertas laborales/prácticas.
- `src/actividades/`: actividades, inscripciones, asistencia, informes y archivos de evidencias.
- `src/encuestas/`: encuestas internas o enlaces a Forms, respuestas y resultados.
- `src/prisma/`: cliente Prisma compartido y conexión/desconexión del ciclo de vida.
- `src/common/`: decoradores, filtro de errores Prisma, transformación, validación de RUT, paginación y utilidades compartidas.
- `prisma/schema.prisma`: modelos, relaciones y enums de MySQL.
- `prisma/migrations/`: historial SQL versionado; crea una migración nueva al modificar el schema.
- `prisma/seed.ts`: datos iniciales.
- `uploads/` (configurable mediante `CARPETA_ARCHIVOS`): archivos de informes/evidencias; los archivos no forman parte del código fuente.

### Frontend (`frontend/`)

- `src/main.ts`, `src/app/app.config.ts`, `src/app/app.routes.ts`: arranque standalone, proveedores globales e índice de rutas con carga diferida.
- `src/app/core/`: URL/errores API, modelos, servicios compartidos (incluidas notificaciones persistidas), guard de roles, interceptor JWT y validadores.
- `src/app/features/auth/`: login y recuperación de clave.
- `src/app/features/layout/`, `ajustes/`: estructura del panel, navegación de notificaciones y ajustes comunes.
- `src/app/features/egresado/`: inicio, ofertas con afiche, actividades, encuestas y vistas de destino de notificaciones.
- `src/app/features/gestion/`: directorio, ofertas, actividades, encuestas e informes para personal.
- `src/app/features/secretaria/`: inicio, registro/carga masiva, comunicaciones y gestión de usuarios.
- `src/app/features/jefatura/`: inicio de jefatura.
- `src/app/features/dashboard/`: perfil del egresado.
- `src/styles.css`, estilos junto a cada feature: estilos globales y específicos.
- `public/`: logos, iconos e imágenes servidos como assets.

## Arquitectura, endpoints y convenciones

### API

- Mantén el patrón NestJS por feature: `*.module.ts`, `*.controller.ts`, `*.service.ts` y `dto/`. El controller define rutas, decoradores y documentación; la lógica de negocio y acceso a datos van en el service.
- Prisma es el acceso a datos. Usa el `PrismaService` inyectado; define cambios de datos en `schema.prisma` y agrega la migración resultante al repositorio.
- Rutas base actualmente expuestas: `/api/auth` (login, perfil, cambio/recuperación de clave), `/api/usuarios`, `/api/especialidades`, `/api/egresados` (incluye `me`, historial y carga-masiva), `/api/comunicaciones`, `/api/ofertas`, `/api/actividades` y `/api/encuestas`. Swagger es la referencia interactiva para métodos, DTOs y respuestas concretas.
- La autenticación JWT y autorización por rol se aplican globalmente. Marca explícitamente endpoints públicos con `@Public()` y permisos con los decoradores existentes (`@Roles()`, `@SoloPersonal()`, etc.). No agregues excepciones implícitas.
- Valida entradas mediante DTOs y decoradores `class-validator`. El `ValidationPipe` global transforma tipos, elimina campos no permitidos y rechaza propiedades desconocidas. Usa pipes existentes como `ParseIntPipe` en parámetros de ID.
- Errores de negocio se expresan con excepciones Nest (`BadRequestException`, `NotFoundException`, `ForbiddenException`, `ConflictException`, etc.); errores Prisma se normalizan mediante el filtro global.
- Documenta rutas con decoradores Swagger (`@ApiTags`, `@ApiOperation`, respuestas y bearer auth) conforme a los controllers vecinos.
- Al agregar rutas estáticas a un controller que tiene `:id`, colócalas antes de las rutas parametrizadas para evitar conflictos de enrutamiento.
- El esquema Prisma y las tablas usan nombres en español y `snake_case` (`egresado`, `fecha_creacion`); respeta nombres, enums y tipos existentes en vez de introducir traducciones inconsistentes.
- Las respuestas paginadas existentes usan `{ total, pagina, por_pagina, total_paginas, datos }`; reutiliza `PaginacionDto`, `rangoPagina` y `respuestaPaginada`.

### Frontend

- Usa componentes Angular standalone y rutas con `loadComponent`; mantén las pantallas agrupadas por feature y rol.
- La inyección moderna del proyecto usa `inject()`. Para estado local reactivo, sigue los ejemplos de `signal`/`computed`; HTTP usa `HttpClient` y RxJS.
- Comparte la ruta API desde `src/app/core/api.ts` (`API_URL`) y reutiliza `mensajeError` para mostrar errores HTTP. El interceptor funcional `tokenInterceptor` agrega el bearer token y cierra sesión ante 401.
- Los formularios de entrada usan formularios reactivos y validadores del framework o de `core/validators`. Conserva las validaciones del cliente junto con las del backend, no como sustituto de estas.
- Respeta los modelos/interfaces existentes, nombres JSON del backend y roles de navegación. La interfaz distingue `jefe_carrera`, `secretaria` y `egresado`, aunque el backend representa las dos primeras cuentas con roles/cargos de cuenta y funcionario.
- Los componentes suelen mantener template y estilos en archivos vecinos; los estilos globales viven en `src/styles.css`. Reutiliza servicios compartidos para autenticación, catálogos, notificaciones y tema.
- TypeScript y plantillas Angular están configurados estrictamente (`strict`, `strictTemplates`, `strictInjectionParameters`); evita `any` y conversiones inseguras en código nuevo.

## Estado real por historia de usuario

Evaluación basada en el código presente (controllers, servicios, esquema y pantallas), no en los pendientes descritos por los README. “Completo” indica que se encontró un flujo que cubre los criterios escritos; se señalan aparte limitaciones del relato más amplio.

| Historia | Estado | Evidencia y límites relevantes |
| --- | --- | --- |
| HU-01 Registrar egresado | **Completo** | Registro personal, contactos y situación laboral; validación en DTO/servicio y creación de cuenta/acceso cuando hay correo. |
| HU-02 Consultar y actualizar egresado | **Completo** | Directorio paginado, detalle, cambios, contactos, situación laboral e historial de modificaciones. |
| HU-03 Carga masiva | **Completo** | Plantilla, parseo CSV, simulación/validación y reporte por fila; las filas válidas se procesan y las inválidas se identifican. |
| HU-04 Comunicaciones | **Completo** | Publicación en portal con destinatarios filtrables, entregas persistidas por egresado, estado/fecha de lectura y destino navegable; envío por correo opcional. SMTP debe estar configurado para enviar correo. |
| HU-05 Publicar oportunidades | **Completo** | Personal crea, actualiza y cierra ofertas, puede notificar al publicar y cargar/reemplazar/eliminar un afiche opcional. |
| HU-06 Consultar/postular a oportunidades | **Parcial** | Se cumple el criterio explícito de consultar ofertas vigentes; la postulación del relato se continúa por enlace o correo externo, sin solicitud, estado ni seguimiento dentro del sistema. |
| HU-07 Agendar actividades | **Completo** | Personal crea actividades visibles con una o varias sesiones (fecha/hora, lugar y código propio por sesión) y cupo configurable. La inscripción permanece a nivel de actividad; `cupo` puede ser nulo (sin límite). |
| HU-08 Registrar asistencia automáticamente | **Parcial** | El check-in autoservicio usa un código por sesión y el personal puede registrar por RUT o ajustar asistencia por sesión. No hay detección pasiva de presencia: el egresado debe introducir el código. |
| HU-09 Encuesta posterior a actividad | **Parcial** | Hay encuestas internas/Forms, preguntas, elegibilidad por asistencia en alguna sesión, término de la última sesión y una respuesta por egresado. La vinculación con actividad sigue siendo opcional. |
| HU-10 Informe consolidado de cierre | **Parcial** | Se consolidan actividad, totales generales, desglose de asistencia por sesión y resultados internos asociados; el guardado del informe y la impresión/guardado como PDF requieren acción del personal. Forms no aporta resultados al sistema. |
| HU-11 Panel de métricas de egresados | **Completo** | Conserva las seis tarjetas y ahora presenta desgloses demográficos, laborales, salariales y de participación calculados desde la base. No hay datos de edad/género en el esquema. |
| HU-12 Visualizar métricas mediante gráficos | **Completo** | El panel de Jefatura usa Chart.js para graficar demografía, situación laboral, rangos y cobertura de sueldos, y participación en actividades recientes. Conserva tarjetas/tablas HU-11 y permite actualizar las métricas bajo demanda. |
| HU-13 Inicio de sesión y acceso por rol | **Completo** | Login por correo/RUT, JWT, guards y rutas por rol; las rutas administrativas sensibles están limitadas a `ADMINISTRADOR`. |

### HU-09: encuesta interna y vínculo con HU-10

Lo que sí existe:

- Secretaría/Jefatura puede crear encuestas `PLATAFORMA` con preguntas `TEXTO`, `SI_NO`, `ESCALA` y `OPCION_MULTIPLE`; también puede crear encuestas `FORMS`.
- En encuestas asociadas a actividad, solo egresados con `asistio: true` en al menos una sesión pueden verlas/consultarlas/responderlas. Las encuestas `PLATAFORMA` esperan al término de la última sesión. Una respuesta por egresado está protegida por validación y restricción única en base de datos.
- El endpoint de resultados agrega conteos por opción, promedios de escala y respuestas de texto.
- El informe de actividad carga las encuestas asociadas y consulta sus resultados internos al abrir la vista consolidada.

Para cerrar las brechas de la encuesta interna:

1. Si HU-09 requiere una encuesta **por actividad**, hacer obligatoria la asociación `id_actividad` para esta modalidad/flujo; actualmente es opcional y una encuesta sin actividad se ofrece a cualquier egresado.
2. Si “después de una actividad” significa una vez finalizada, mantener la validación del horario de término de la última sesión al listar/consultar/responder encuestas `PLATAFORMA`.
3. La publicación, activación/cierre y fecha límite dependen de acciones manuales del personal; no se genera ni activa automáticamente una encuesta al finalizar la actividad. Al publicar, se puede emitir una notificación opcional a todos o a los asistentes, pero no se programa una notificación al término de la actividad.
4. `FORMS` es un enlace externo: el sistema no importa respuestas ni calcula sus resultados. Para reportes cuantitativos consistentes, usar `PLATAFORMA` o diseñar e implementar explícitamente una integración externa.

Para HU-10, los resultados internos se consultan en vivo al cargar el informe, pero no se guardan como una instantánea del informe. El registro `informe_cierre` guarda objetivo, flujo, resultados/observaciones introducidos por personal y cifras de asistencia; los resultados de encuesta se ensamblan en el frontend desde `/encuestas/:id/resultados`. La vista usa `window.print()` para imprimir/guardar PDF; no hay generación automática de PDF en servidor. Si una encuesta o sus respuestas cambian/eliminan, una nueva consulta del informe puede mostrar resultados distintos o ninguno.

`recalcularInforme()` actualiza los totales al inscribir/cancelar, registrar/quitar una inscripción y modificar asistencia por sesión o check-in. `total_asistentes` cuenta egresados únicos con asistencia en una o más sesiones; el detalle y el informe consolidado muestran las cifras por sesión.

### HU-11/HU-12: métricas, gráficos y actualización

`GET /api/egresados/metricas` calcula actualmente, consultando la base de datos en cada solicitud:

- Total de egresados y número/porcentaje de perfiles completos (`estado_perfil = ACTIVO`).
- Egresados con situación laboral actual y porcentaje de empleabilidad (situaciones actuales `EMPLEADO` o `INDEPENDIENTE`, sobre quienes tienen situación actual informada).
- Egresados que asistieron al menos a una actividad y porcentaje sobre el total.
- Egresados con al menos una respuesta de encuesta y porcentaje sobre el total.
- Número de informes y promedio simple de `porcentaje_asistencia` de esos informes.

El endpoint también entrega y el panel presenta:

- Conteo por especialidad, año de egreso y ciudad; nulos/vacíos se consolidan como “Sin especialidad” o “Sin especificar”. Años van cronológicamente; ciudades y especialidades por conteo descendente.
- Conteo y porcentaje por cada estado laboral actual más “Sin informar”; el porcentaje usa el total de egresados como denominador.
- Distribución por `rango_sueldo`, más `con_dato`/`sin_dato` y porcentajes sobre egresados con situación laboral actual. `sin_dato` incluye nulos y `NO_INFORMA`.
- Hasta 12 actividades iniciadas más recientes con inscritos, asistentes y respuestas de encuestas internas (`PLATAFORMA`).
- El endpoint acepta `anio_egreso_desde` y `anio_egreso_hasta` inclusivos; el panel actualiza las métricas automáticamente tras una breve pausa al escribir y al borrar ambos campos vuelve a todas las cohortes. Al filtrar se excluyen egresados sin año de egreso. La exportación CSV contiene los agregados visibles como evidencia complementaria, no como ficha oficial CNA.
- Cobertura de datos de contacto (correo/teléfono registrado) y perfiles cuya `fecha_actualizacion` cae dentro de los últimos 12 meses. Esto mide presencia de datos y modificación del perfil; no confirma que el contacto siga vigente ni que se haya actualizado específicamente la situación laboral.

El esquema no incluye edad/fecha de nacimiento ni género, por lo que esas dimensiones no se pueden calcular sin ampliar los datos. El sueldo se distribuye por rangos existentes; no hay promedio de sueldo numérico. El endpoint está protegido con `@SoloPersonal()` (incluye Secretaría), aunque la ruta de pantalla de Jefatura sí restringe el acceso al rol Jefatura/administrador; si las métricas deben ser exclusivas de Jefatura, alinear la autorización del endpoint.

Al filtrar por cohorte, demografía, empleo, sueldo, contacto y participación se recalculan sobre el conjunto seleccionado. El número y promedio de asistencia de informes de cierre siguen siendo globales, porque `informe_cierre` no conserva el desglose por cohorte. La exportación CSV debe tratarse como respaldo agregado para análisis, no como reemplazo de las fichas de datos oficiales ni del juicio autoevaluativo.

HU-12 está implementada en el panel de Jefatura con Chart.js. Los gráficos consumen directamente los agregados de `GET /api/egresados/metricas`: especialidad, año de egreso, ciudad, situación laboral, distribución por rango y cobertura `con_dato`/`sin_dato` de sueldos, e inscritos/asistentes/respuestas internas por actividad reciente. Se conservan las tarjetas y tablas de HU-11. El botón de actualización vuelve a consultar el endpoint y destruye las instancias anteriores al dibujar los nuevos datos; las instancias se destruyen también al salir del componente. No hay polling ni actualización automática al cambiar datos en otras vistas: se actualiza al abrirse o al pulsar el botón.

Las métricas de HU-11 no están cacheadas: una nueva solicitud vuelve a consultar los datos base, por lo que un registro/cambio se refleja al siguiente GET. La pantalla del panel consulta al crearse el componente y ofrece actualización bajo demanda; no hay polling ni actualización en vivo desde otras vistas.

### Notificaciones persistentes, destinos y afiches (etapas 3–5)

- `comunicacion` mantiene el contenido y filtros de audiencia, además de `tipo_destino` (`GENERAL`, `ACTIVIDAD`, `SESION`, `OFERTA`, `ENCUESTA`) e `id_destino`. Cada destinatario egresado tiene una fila `notificacion` única por comunicación, con `leida`, `fecha_lectura` y `fecha_entrega`.
- Endpoints para la campanita: `GET /api/comunicaciones/notificaciones`, `PATCH /api/comunicaciones/notificaciones/leidas` (IDs visibles), `PATCH /api/comunicaciones/notificaciones/leidas/todas` y `PATCH /api/comunicaciones/notificaciones/:id/leida`. El detalle general sigue en `GET /api/comunicaciones/:id`; se comprueba que el egresado sea destinatario.
- Al publicar comunicación manual se crean entregas persistentes para los egresados que coinciden con filtros. La notificación es independiente de correo SMTP. Al abrir la campanita se marcan como leídas las filas visibles; la opción manual marca todas.
- Actividades, encuestas y ofertas aceptan `notificar` y `mensaje_notificacion` al crear. Las encuestas permiten destino a todos o a asistentes; en Forms las respuestas se mantienen en el proveedor externo y no se importan a la BD automáticamente.
- Para abrir destinos de egresado existen detalles seguros por ID en actividades y sesiones; no se exponen códigos de asistencia ni información de otros egresados. `GET /api/ofertas/:id` presenta el detalle. El navegador abre Forms mediante enlace HTTP(S) validado.
- Las ofertas guardan el nombre de archivo en `imagen_archivo`; el archivo se guarda bajo `CARPETA_ARCHIVOS/ofertas`, máximo 5 MB y tipos JPG/PNG/WEBP. El endpoint de imagen es público solo para ofertas vigentes, porque los elementos `<img>` no envían el bearer token; expone solo el afiche, no el registro privado. Reemplazar/eliminar oferta o imagen limpia el archivo asociado.
- La migración `20261210000000_notificaciones_y_afiches` agrega la persistencia sin backfill: comunicaciones históricas no reciben filas `notificacion`, por lo que el contador y listado persistentes aplican a publicaciones nuevas. La campanita de personal conserva acceso a comunicaciones recientes, pero no lleva estado persistente individual de lectura.

### Vacíos transversales observados en historias

- **Postulación (HU-06):** no se almacena una postulación ni su estado; solo se entrega URL/correo de contacto para continuar fuera del sistema.
- **Asistencia (HU-08):** cada sesión tiene código y asistencia propios, pero el código acota la ventana temporal y no detecta automáticamente la presencia. También se ofrece registro manual por RUT al personal.
- **Cupos (HU-07):** el alta de inscripciones usa transacción serializable, impide exceder el cupo y evita duplicados; la cancelación libera el registro. Si el personal reduce el cupo después de inscribir personas, no se encontró una validación para impedir que el nuevo cupo quede por debajo de las inscripciones existentes.
- **Roles:** frontend distingue `jefe_carrera`, `secretaria` y `egresado`; backend usa `ADMINISTRADOR`, `FUNCIONARIO` y `EGRESADO` (Jefatura corresponde a administrador y Secretaría a funcionario). Mantener autorización en backend además del guard visual. Usuarios/funcionarios y catálogo de especialidades usan `ADMINISTRADOR`; operaciones de personal generales usan `@SoloPersonal()`.
- **Correo:** comunicaciones, códigos de recuperación y accesos dependen de SMTP. Con `SMTP_HOST` vacío, el envío queda desactivado; verificar el resultado reportado por el backend y no asumir que publicar equivale a enviar correo.
- **Verificación de correo:** existe `fecha_verificacion` en el esquema/perfil, pero no se identificó un endpoint o flujo de verificación.
- **Pruebas:** no hay script de pruebas backend y solo se encontró `frontend/src/app/app.component.spec.ts`. Añadir pruebas focalizadas para reglas de negocio y autorización al completar estas historias; no inferir cobertura funcional de la compilación.
- **Documentación:** los README contienen pendientes antiguos (por ejemplo, módulos que ahora tienen controller, servicio y pantalla). Confirmar el código actual antes de registrar una funcionalidad como pendiente o completa.

## Reglas para cambios en etapas finales

- Mantener módulos Nest por feature y separar controller (HTTP/Swagger), service (reglas de negocio) y DTO (validación). Reutilizar `PrismaService`, excepciones Nest, decoradores de rol y helpers comunes.
- Mantener nombres JSON/Prisma en español y `snake_case` donde ya se usan; no cambiar silenciosamente formas de respuesta consumidas por Angular. Si cambia un contrato, actualizar todos sus consumidores y documentación Swagger en el mismo cambio.
- Para cambios de esquema, editar `backend/prisma/schema.prisma`, generar una migración versionada y conservar compatibilidad con los datos existentes. Las inscripciones son por actividad (`inscripcion_actividad`) y la asistencia es por sesión (`asistencia_actividad`); no editar migraciones anteriores como atajo.
- Preservar transacciones, restricciones únicas y lógica común de inscripción/asistencia. Recalcular cifras derivadas en cada mutación que altere su fuente, incluida la inscripción/cancelación cuando afecte informes.
- Mantener rutas estáticas antes de `:id`; usar DTOs/validadores y pipes existentes, `ParseIntPipe` para IDs, `@Public()` solo para rutas intencionalmente públicas y autorización en servidor.
- En Angular, conservar componentes standalone, rutas lazy, `inject()`, `HttpClient`/RxJS y estado `signal`/`computed`; centralizar URL API/errores en `core/api.ts`, conservar modelos y validaciones reactivas.
- Para métricas, devolver agregados calculados desde los datos base y documentar numerador, denominador y tratamiento de datos faltantes. La capa de gráficas debe consumir la misma respuesta, no recalcular definiciones distintas.
- Al tocar HU-09/HU-10, probar tanto encuesta de plataforma como Forms, encuesta sin actividad, no asistente, encuesta cerrada, respuesta duplicada, informe sin encuesta y actualización/cancelación de inscripción/asistencia.
- Al tocar actividades/ofertas/roles, verificar límites de cupo concurrentes, ofertas vencidas y acceso por cada rol en backend y frontend. No confiar solo en guards de navegación de Angular.
- Ejecutar los comandos existentes del paquete afectado (`npm run build`; `npm test` en frontend). No hay script backend de tests ni suite e2e configurada.
