# Sistema de Seguimiento de Egresados ICCI

- `backend/`: API REST con NestJS + Prisma + MySQL. Swagger en http://localhost:3000/docs
- `frontend/`: aplicación Angular. Corre en http://localhost:4200

## Cómo levantarlo

1. Iniciar MySQL desde el panel de XAMPP.
2. Backend:
   ```bash
   cd backend
   npm install
   npx prisma migrate deploy
   npm run prisma:seed
   npm run start:dev
   ```
   Para aplicar migraciones se usa `migrate deploy`. Hoy `npx prisma migrate dev` falla (error P3006) porque la
   migración `20261217010000_datos_personales_academicos` consulta la tabla `_prisma_migrations`, que no existe en la
   base temporal ("shadow database") que usa `migrate dev`. Para crear una migración nueva ver `backend/README.md`.
3. Frontend (en otra terminal):
   ```bash
   cd frontend
   npm install
   npm start
   ```

Cuenta de administrador del seed: `admin@icci.cl` / `Admin1234`.

## Despliegue en producción

Con Docker (MySQL + API + frontend con Nginx):

```bash
cp backend/.env.production.example backend/.env.production   # completar los valores
docker compose up -d --build
docker compose exec backend npm run prisma:seed               # solo la primera vez
```

Las variables están separadas por entorno: `backend/.env` (desarrollo, plantilla `.env.example`) y
`backend/.env.production` (producción con `NODE_ENV=production`, plantilla `.env.production.example`).
El frontend usa `src/environments/environment.ts` en desarrollo y `environment.prod.ts` al compilar.

- Instalación con Docker: [DESPLIEGUE.md](DESPLIEGUE.md)
- Funcionalidades, roles, arquitectura y API: [DOCUMENTACION.md](DOCUMENTACION.md)

## Cambios de la reunión con el cliente (18-11-2026)

- Los egresados activan su cuenta **solo con el RUT** y pueden iniciar sesión con RUT o correo.
- Actores del personal: **Jefatura de Carrera** (todos los permisos, incluida la gestión de cuentas) y **Secretaría**.
- Carreras iniciales: **Ingeniería Civil en Computación e Informática** e **Ingeniería en Ciencia de Datos**.
- Comunicaciones con **rango de años de titulación** (desde/hasta) y envío opcional por correo.
- El egresado puede actualizar nombres, apellidos y sexo; solicita correcciones de RUT, fecha de nacimiento y datos académicos a Secretaría o Jefatura.
- El año de titulación se guarda por separado del año de egreso; los años históricos de egreso no se convierten automáticamente.
- Nuevas secciones: **Carga masiva** (flujo completo), **Actividades** con asistencia, **Informes de cierre**
  (objetivo, flujo, asistencia, PDF y evidencias) y **Encuestas** (en la plataforma o con enlace a Google Forms).

Para aplicar la migración nueva en una BD existente:

```bash
cd backend
npm install
npx prisma migrate deploy
```

Envío de comunicaciones por correo: completar las variables `SMTP_*` del `.env` (ver `.env.example`) con la
cuenta que entregue el cliente. Mientras estén vacías, las comunicaciones solo se publican en el portal.
Los PDF de informes y evidencias se guardan en `backend/uploads/` (no se suben al repositorio).

## Perfil y carga de Registraduría

- El RUT, la fecha de nacimiento y los datos académicos son de solo lectura para el egresado. El personal puede corregirlos en el directorio.
- Cada egresado tiene un solo correo de contacto y acceso. Para modificarlo desde su perfil debe confirmar su contraseña actual; el correo también se usa para recuperar la cuenta.
- La migración de correo único conserva el principal y elimina los adicionales. Si existe una cuenta, actualiza su correo de acceso; se detiene antes de eliminar datos si detecta conflictos entre cuentas. Conviene respaldar la base y avisar a los usuarios antes de aplicarla.
- El egresado selecciona país, región/estado/provincia y ciudad de catálogos locales. Si la división o localidad no aparece puede enviarla para revisión;
  el personal la encuentra con el filtro «Pendiente de revisión» del directorio y puede aprobarla.
- Las regiones antiguas no se deducen automáticamente. Algunas divisiones se muestran en el idioma del catálogo y pueden faltar ciudades.
- Divisiones administrativas: [GeoNames](https://www.geonames.org/), archivo [admin1CodesASCII.txt](https://download.geonames.org/export/dump/admin1CodesASCII.txt), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Nombres de regiones de Chile adaptados al español.
- Los países asignados automáticamente a registros antiguos se dejan sin confirmar cuando no hay un cambio posterior
  registrado. El año de egreso histórico permanece separado del año de titulación, también en comunicaciones anteriores.
- La API utiliza `carreras` e `id_carrera`; Prisma conserva los nombres anteriores de tabla y columna por compatibilidad
  con los datos existentes. Los filtros y métricas utilizan `anio_titulacion`.
- En Carga masiva, el selector de archivo reconoce el CSV de Registraduría UTF-8. Se separan las dos primeras palabras
  como apellidos y el resto como nombres; el egresado puede corregirlos. Las fechas de nacimiento aceptan `DD/MM/AAAA`
  o `DD/MM/AA`: años `70–99` se interpretan como `1970–1999` y `00–69` como `2000–2069`. La regla puede producir
  una fecha incorrecta si el siglo real es otro; las fechas inválidas o futuras bloquean la importación.
- La importación se cancela completa si hay errores o registros duplicados. Conserva el nombre original y **no crea
  cuentas ni envía correos**. El formato general anterior sigue admitiéndose con su comportamiento original.
- «Descargar egresados Excel» exporta un archivo `.xlsx` con una fila por egresado, datos personales,
  académicos, de contacto y situación laboral actual. No exporta contraseñas ni historiales. La importación sigue usando CSV.
  El Excel omite el año de egreso histórico, la marca de localidad pendiente y las fechas de creación y actualización.
- «Exportar evidencia Excel» descarga los indicadores y el filtro de cohorte aplicados en el panel de jefatura.
