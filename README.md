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

Con Docker (MySQL + API + frontend con Nginx):

```bash
cp backend/.env.production.example backend/.env.production   # completar los valores
docker compose up -d --build
docker compose exec backend npm run prisma:seed               # solo la primera vez
```

Las variables están separadas por entorno: `backend/.env` (desarrollo, plantilla `.env.example`) y
`backend/.env.production` (producción con `NODE_ENV=production`, plantilla `.env.production.example`).
El frontend usa `src/environments/environment.ts` en desarrollo y `environment.prod.ts` al compilar.

- Instalación paso a paso (Docker o manual), respaldos y actualización: [DESPLIEGUE.md](DESPLIEGUE.md)
- Funcionalidades, roles, arquitectura y API: [DOCUMENTACION.md](DOCUMENTACION.md)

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
