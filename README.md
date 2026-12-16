# Sistema de Seguimiento de Egresados ICCI

- `backend/`: API REST con NestJS + Prisma + MySQL. Swagger en http://localhost:3000/docs
- `frontend/`: aplicación Angular. Corre en http://localhost:4200

## Cómo levantarlo

1. Iniciar MySQL desde el panel de XAMPP.
2. Backend:
   ```bash
   cd backend
   npm install
   npx prisma migrate dev
   npm run prisma:seed
   npm run start:dev
   ```
3. Frontend (en otra terminal):
   ```bash
   cd frontend
   npm install
   npm start
   ```

Cuenta de administrador del seed: `admin@icci.cl` / `Admin1234`.

## Despliegue en producción

Las variables están separadas por entorno: `backend/.env` (desarrollo, plantilla `.env.example`) y
`backend/.env.production` (producción con `NODE_ENV=production`, plantilla `.env.production.example`).
El frontend usa `src/environments/environment.ts` en desarrollo y `environment.prod.ts` al compilar.
Los pasos completos están en [DESPLIEGUE.md](DESPLIEGUE.md).

## Cambios de la reunión con el cliente (18-11-2026)

- Los egresados activan su cuenta **solo con el RUT** y pueden iniciar sesión con RUT o correo.
- Actores del personal: **Jefatura de Carrera** (todos los permisos, incluida la gestión de cuentas) y **Secretaría**.
- Especialidades: se quitó Ejecución y se agregó **Ingeniería en Ciencia de Datos**.
- Comunicaciones con **rango de años de egreso** (desde/hasta) y envío opcional por correo.
- El egresado puede corregir sus datos de egreso durante **1 año** desde su registro.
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

## Cierre del informe de cierre (27-11-2026)

- En cada actividad, **Cerrar y descargar informe** guarda el informe, lo cierra y descarga el PDF oficial
  (logos UTA/ICCI, sin la URL ni la fecha que agrega el navegador). El PDF queda además en los anexos del informe.
- Un informe cerrado no se puede editar: tampoco sus anexos ni la asistencia de la actividad. Solo la
  **Jefatura de Carrera** puede reabrirlo.
- **Descargar PDF** genera el mismo documento en cualquier momento; si el informe no está cerrado sale como borrador.

Para aplicarlo en una BD existente (instala `pdfkit` y agrega la columna `fecha_cierre`):

```bash
cd backend
npm install
npx prisma migrate deploy
```
