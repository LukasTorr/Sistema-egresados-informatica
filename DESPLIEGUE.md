# Guía de despliegue

Sistema de Seguimiento de Egresados ICCI: backend NestJS + Prisma + MySQL y frontend Angular.

## 1. Variables de entorno por entorno

| Entorno | Se activa con | Backend lee | Plantilla | Frontend usa |
|---|---|---|---|---|
| Desarrollo | `NODE_ENV` vacío | `backend/.env` | `backend/.env.example` | `src/environments/environment.ts` (`ng serve`) |
| Producción | `NODE_ENV=production` | `backend/.env.production` | `backend/.env.production.example` | `src/environments/environment.prod.ts` (`ng build`) |

- Los archivos `.env` y `.env.production` reales **no se suben a git** (están en `backend/.gitignore`). Solo se suben las plantillas `*.example`.
- Las variables definidas en el sistema (PM2, Docker, panel del hosting) tienen prioridad sobre las del archivo.
- En producción la API **no arranca** si falta algo o quedan valores de ejemplo (`CAMBIAR_...`, `JWT_SECRET` corto, `URL_FRONTEND` con localhost, `CORS_ORIGEN` vacío). El error dice qué variable corregir.
- Prisma (`migrate`, `seed`) usa el mismo archivo que la API según `NODE_ENV`.

### Variables del backend

| Variable | Desarrollo | Producción |
|---|---|---|
| `DATABASE_URL` | MySQL local (XAMPP) | MySQL del servidor, con un usuario propio (no `root`) |
| `JWT_SECRET` | cualquier texto | aleatorio, 32+ caracteres (ver comando en la plantilla) |
| `JWT_EXPIRES_IN` | `8h` | `8h` |
| `PORT` | `3000` | puerto interno detrás de Nginx (ej. `3000`) |
| `ADMIN_CORREO` / `ADMIN_CONTRASENA` | `admin@icci.cl` / `Admin1234` | correo real de Jefatura y contraseña de 12+ caracteres (solo para el seed) |
| `SMTP_HOST`, `SMTP_PUERTO`, `SMTP_SEGURO`, `SMTP_USUARIO`, `SMTP_CONTRASENA`, `SMTP_REMITENTE` | vacío o Ethereal | cuenta de correo que entrega el cliente |
| `URL_FRONTEND` | `http://localhost:4200` | `https://dominio-del-sistema` (va en los correos) |
| `CARPETA_ARCHIVOS` | `uploads` | ruta absoluta fuera del código, ej. `/var/lib/sistema-egresados/uploads` |
| `CORS_ORIGEN` | vacío (cualquiera) | `https://dominio-del-sistema` (obligatorio) |
| `SWAGGER_HABILITADO` | `true` | `false` (poner `true` solo para revisar la API) |

### Frontend

`apiUrl` en `environment.prod.ts` vale `/api`: el frontend llama a la API en su mismo dominio y Nginx la reenvía al backend.
Si la API queda en otro dominio, cambia `apiUrl` por la dirección completa (ej. `https://api.dominio.cl/api`) y agrega el dominio del frontend en `CORS_ORIGEN`.
Ese archivo termina en el JavaScript público: nunca pongas claves ahí.

## 2. Requisitos del servidor

- Node.js 20 o 22 (LTS) y npm.
- MySQL 8 (o MariaDB compatible) con una base `sistema_egresados` en `utf8mb4`.
- Nginx (u otro servidor web) con HTTPS.
- PM2 u otro gestor para mantener la API encendida.

## 3. Backend

```bash
cd backend
npm install
cp .env.production.example .env.production   # y completar todos los valores
npm run build

# Linux / macOS
export NODE_ENV=production
# Windows PowerShell:  $env:NODE_ENV="production"

npm run prisma:deploy        # aplica las migraciones (no borra datos)
npm run prisma:seed          # solo la primera vez: especialidades y cuenta de Jefatura
npm run start:prod           # o con PM2: NODE_ENV=production pm2 start dist/main.js --name sse-api
```

Después del primer ingreso, cambia la contraseña de Jefatura desde la plataforma y borra `ADMIN_CONTRASENA` del archivo.
No uses `prisma migrate dev` ni `prisma:seed:demo` en producción (el seed demo se niega a correr con `NODE_ENV=production`).

## 4. Frontend

```bash
cd frontend
npm install
npm run build                # usa environment.prod.ts
```

Sube el contenido de `frontend/dist/egresados-uta/browser/` a la carpeta pública del servidor web.

## 5. Nginx (ejemplo, mismo dominio para frontend y API)

```nginx
server {
    server_name dominio-del-sistema;
    root /var/www/sistema-egresados;          # contenido de dist/egresados-uta/browser
    index index.html;

    client_max_body_size 12m;                 # PDF de informes de hasta 10 MB

    location /api/ {
        proxy_pass http://127.0.0.1:3000;     # mismo PORT del .env.production
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location / {
        try_files $uri $uri/ /index.html;     # rutas de Angular
    }
    # listen 443 ssl; certificados (por ejemplo con certbot)
}
```

## 6. Antes de entregar

- [ ] `.env.production` completo y fuera de git.
- [ ] La API arranca y el log dice `Entorno: producción (variables de .env.production)`.
- [ ] El log dice `Conexión SMTP verificada` (si ya está la cuenta de correo).
- [ ] Iniciar sesión, subir un PDF de informe y una imagen de oferta funciona.
- [ ] Respaldos programados de la base de datos y de `CARPETA_ARCHIVOS`.
