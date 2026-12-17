# Documentación del sistema

**Sistema de Seguimiento de Egresados ICCI** (SSE)
Carrera de Ingeniería Civil en Computación e Informática, Universidad de Tarapacá.

Plataforma web para mantener contacto con los egresados de la carrera: registro y actualización de sus datos, comunicaciones, ofertas laborales, actividades con control de asistencia, encuestas e informes de cierre.

Instalación y puesta en marcha: [DESPLIEGUE.md](DESPLIEGUE.md).

---

## 1. Usuarios y permisos

| Rol | Quién es | Qué puede hacer |
|---|---|---|
| **Jefatura de Carrera** (cuenta `ADMINISTRADOR`) | Jefe/a de carrera | Todo lo de Secretaría, más el panel de métricas y la gestión de cuentas del personal |
| **Secretaría** (cuenta `FUNCIONARIO`) | Personal administrativo | Registrar egresados (uno a uno o por carga masiva CSV), directorio, comunicaciones, ofertas, actividades, encuestas e informes |
| **Egresado** (cuenta `EGRESADO`) | Titulados de la carrera | Ver y corregir su perfil, ver comunicaciones y ofertas, inscribirse y marcar asistencia en actividades, responder encuestas |

La cuenta inicial que crea el seed (`ADMIN_CORREO`) también es `ADMINISTRADOR`, pero no tiene cargo de Jefatura y se muestra como **Administrador**. Desde ella se crea la cuenta de Jefatura de Carrera y las de Secretaría.

### Acceso de los egresados

1. Secretaría registra al egresado (formulario o carga masiva).
2. El sistema genera una **contraseña temporal** y la envía por correo.
3. El egresado inicia sesión con **RUT o correo** y debe cambiar la contraseña en el primer ingreso.
4. Si la olvida, la recupera con un código enviado a su correo (**Recuperar contraseña**).

El egresado puede actualizar sus nombres, apellidos, sexo, residencia (país, región y ciudad), teléfono, situación laboral y correo (confirmando su contraseña; el correo también es su usuario de acceso). El RUT, la fecha de nacimiento y los datos académicos (carrera, año de ingreso, año y fecha de titulación) solo los corrige Secretaría o Jefatura.

## 2. Funcionalidades

| Módulo | Descripción | Historia de usuario |
|---|---|---|
| Inicio de sesión | Por rol, con correo o RUT; contraseña temporal y recuperación por código | HU-13 |
| Registro de egresados | Formulario individual con validación de RUT | HU-01 |
| Directorio | Búsqueda y filtros de egresados; ficha con correos, teléfonos, situación laboral e historial de cambios | HU-02 |
| Carga masiva | Importación por CSV con plantilla descargable y reporte de errores por fila; reconoce el CSV de Registraduría (sin crear cuentas ni enviar correos); exportación de egresados a Excel | HU-03 |
| Comunicaciones | Avisos a egresados filtrados por carrera y rango de año de titulación; envío opcional por correo; notificaciones en el portal | HU-04 |
| Ofertas laborales | Publicación con imagen o afiche, enlace o correo para postular | HU-05, HU-06 |
| Actividades | Con cupo, sesiones e inscripción de egresados | HU-07 |
| Asistencia | El egresado marca asistencia con un código de 6 caracteres (válido desde 1 h antes del inicio hasta el término); también se puede registrar a mano | HU-08 |
| Encuestas | En la plataforma o con enlace a Google Forms; las ligadas a una actividad solo las ven quienes asistieron; resultados por pregunta | HU-09 |
| Informes de cierre | Objetivo, desarrollo, asistencia, PDF y evidencias de cada actividad; informe consolidado imprimible | HU-10 |
| Panel de Jefatura | Métricas de egresados (situación laboral, carrera, año de titulación, ciudad), filtro por cohorte de titulación y evidencia exportable a Excel | — |
| Ajustes | Cambio de contraseña y tema claro/oscuro | — |

## 3. Arquitectura

```
Navegador ──HTTPS──► Nginx (frontend)
                       ├── /        → aplicación Angular (archivos estáticos)
                       └── /api/... → API NestJS :3000 ──► MySQL 8
                                          └── carpeta de archivos (PDF, evidencias, imágenes)
                                          └── servidor SMTP (correos)
```

| Capa | Tecnología | Carpeta |
|---|---|---|
| Frontend | Angular 19 (componentes standalone), Chart.js | `frontend/` |
| Backend | NestJS 11, Prisma 6, JWT, class-validator, Nodemailer | `backend/` |
| Base de datos | MySQL 8 (`utf8mb4`) | esquema en `backend/prisma/schema.prisma` |
| Contenedores | Docker + Docker Compose | `docker-compose.yml`, `backend/Dockerfile`, `frontend/Dockerfile` |

### Seguridad

- Contraseñas con hash **bcrypt**; sesión con **JWT** (duración `JWT_EXPIRES_IN`, por defecto 8 h).
- Todas las rutas de la API requieren token salvo inicio de sesión y recuperación de contraseña. Cada ruta indica qué roles la pueden usar.
- Validación de todos los datos de entrada (los campos no esperados se rechazan).
- En producción la API se niega a arrancar con configuración insegura (ver DESPLIEGUE.md, sección 2).
- CORS restringido al dominio del sistema; Swagger desactivado por defecto.

## 4. Estructura del código

```
backend/
  prisma/
    schema.prisma          modelo de datos
    migrations/            historial de cambios de la base (se aplican con prisma migrate deploy)
    seed.ts                datos iniciales: carreras y cuenta del Administrador
    seed-demo.ts           datos de prueba (solo desarrollo)
  src/
    auth/                  login, perfil, cambio y recuperación de contraseña, guards de JWT y roles
    usuarios/              cuentas del personal
    egresados/             registro, directorio, perfil, carga masiva, métricas
    especialidades/        catálogo de carreras (ruta /api/carreras)
    ubicaciones/           países, regiones y ciudades (catálogos locales)
    comunicaciones/        comunicaciones y notificaciones
    ofertas/               ofertas laborales e imágenes
    actividades/           actividades, sesiones, inscripción, asistencia, informes de cierre
    encuestas/             encuestas, preguntas y respuestas
    correo/                envío de correos (SMTP)
    config/entorno.ts      lectura y validación de variables de entorno
    common/                validadores (RUT), decoradores, filtros y utilidades
  Dockerfile, docker-entrypoint.sh

frontend/
  src/app/
    core/                  servicios (auth, notificaciones, catálogos), guards, interceptor del token, modelos
    features/
      auth/                login y recuperar contraseña
      jefatura/            panel de métricas y funcionarios
      secretaria/          inicio, registrar, carga masiva, comunicaciones, usuarios
      gestion/             directorio, ofertas, actividades, informes, encuestas (compartido Jefatura/Secretaría)
      egresado/            inicio, ofertas, actividades, encuestas, notificaciones
      dashboard/perfil/    perfil del egresado
      layout/              barra lateral, cambio obligatorio de contraseña
  src/environments/        environment.ts (desarrollo) y environment.prod.ts (producción)
  public/                  logos e imágenes
  nginx/default.conf       configuración de Nginx del contenedor
  Dockerfile
```

## 5. Modelo de datos

| Grupo | Tablas |
|---|---|
| Cuentas | `cuenta`, `funcionario`, `codigo_recuperacion` |
| Egresados | `egresado`, `egresado_correo`, `egresado_telefono`, `situacion_laboral`, `movimiento_perfil` (historial de cambios), `especialidad` (en el código y la API se llama `carrera`) |
| Comunicación | `comunicacion`, `notificacion`, `oferta_laboral` |
| Actividades | `actividad`, `sesion_actividad`, `inscripcion_actividad`, `asistencia_actividad`, `informe_cierre`, `archivo_informe` |
| Encuestas | `encuesta`, `pregunta`, `respuesta_encuesta`, `respuesta_pregunta` |

Los cambios a la base se hacen **solo con migraciones de Prisma** (`backend/prisma/migrations/`). Con Docker se aplican automáticamente cada vez que arranca el backend.

## 6. API REST

Todas las rutas comienzan con `/api`. La documentación interactiva (Swagger) está en `/docs` cuando `SWAGGER_HABILITADO=true`.

| Recurso | Rutas principales |
|---|---|
| `/api/auth` | `POST login`, `GET perfil`, `PATCH contrasena`, `POST recuperar-contrasena`, `POST recuperar-contrasena/confirmar` |
| `/api/usuarios` | listar cuentas, `POST funcionarios`, `PATCH :id_cuenta/estado` |
| `/api/egresados` | CRUD, `GET me` / `PATCH me` / `PATCH me/correo` (egresado), aprobar localidad, correos, teléfonos, situaciones laborales, historial, métricas, accesos pendientes |
| `/api/egresados/carga-masiva` | plantilla, carga de CSV (formato general o Registraduría), exportación CSV y datos para Excel |
| `/api/carreras` | listar, crear, editar |
| `/api/ubicaciones` | `paises`, `regiones?pais=`, `ciudades?pais=&region=` |
| `/api/comunicaciones` | crear, listar, `mis-comunicaciones`, notificaciones y marcar como leídas |
| `/api/ofertas` | CRUD e imagen |
| `/api/actividades` | CRUD, inscripción, sesiones, códigos y registro de asistencia, informe de cierre y archivos |
| `/api/encuestas` | CRUD, responder, resultados |

## 7. Archivos y correo

- **Archivos subidos** (PDF de informes, evidencias, imágenes de ofertas): se guardan en `CARPETA_ARCHIVOS` (con Docker, en el volumen `archivos`). No van en la base de datos: hay que respaldarlos aparte.
- **Correo**: contraseñas temporales, recuperación de contraseña y comunicaciones. Usa la cuenta SMTP configurada en `SMTP_*`. Sin ella el sistema funciona pero no envía correos (las comunicaciones solo se ven en el portal).

## 8. Desarrollo local

Ver [README.md](README.md): MySQL local (XAMPP), `backend/.env` a partir de `backend/.env.example`, `npm run start:dev` en el backend y `npm start` en el frontend.
