# Guía de instalación con Docker

Sistema de Seguimiento de Egresados ICCI: base de datos MySQL, API NestJS y página web Angular servida con Nginx, cada uno en su contenedor.
El proyecto se entrega en un archivo .zip. La descripción del sistema está en [DOCUMENTACION.md](DOCUMENTACION.md).

## 1. Requisitos del servidor

- Linux con **Docker Engine 24+** y el plugin **Docker Compose v2** (`docker compose version`).
- Unos 2 GB de RAM libres y 5 GB de disco.
- Un servidor web o proxy con HTTPS delante (Nginx, Apache, Traefik o el que use la institución).

---

## 2. Configuración (`backend/.env.production`)

Toda la configuración va en **un solo archivo**: `backend/.env.production`, creado a partir de la plantilla `backend/.env.production.example`.

- Este archivo tiene contraseñas: no compartirlo ni subirlo a ningún repositorio.
- En producción la API **no arranca** si falta algo o quedan valores de ejemplo (`CAMBIAR_...`, `JWT_SECRET` corto, `URL_FRONTEND` con localhost, `CORS_ORIGEN` vacío). El error dice qué variable corregir.

| Variable | Qué poner en producción |
|---|---|
| `DATABASE_URL` | `mysql://egresados:<MYSQL_PASSWORD>@db:3306/sistema_egresados` (el host es `db`) |
| `MYSQL_DATABASE`, `MYSQL_USER`, `MYSQL_PASSWORD`, `MYSQL_ROOT_PASSWORD` | Con estos datos se crea la base la primera vez. Deben coincidir con `DATABASE_URL` |
| `JWT_SECRET` | Aleatorio, 32+ caracteres: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` u `openssl rand -hex 48` |
| `JWT_EXPIRES_IN` | `8h` |
| `PORT` | `3000` (Docker lo fija solo) |
| `ADMIN_CORREO` / `ADMIN_CONTRASENA` | Correo real de Jefatura y contraseña de 12+ caracteres (solo los usa el seed inicial) |
| `SMTP_HOST`, `SMTP_PUERTO`, `SMTP_SEGURO`, `SMTP_USUARIO`, `SMTP_CONTRASENA`, `SMTP_REMITENTE` | Cuenta de correo que entrega la universidad. Pueden quedar vacías al instalar: el sistema funciona pero no envía correos. Se completan después (ver sección 6) |
| `URL_FRONTEND` | `https://dominio-del-sistema` (va en los correos) |
| `CARPETA_ARCHIVOS` | Se puede dejar como está: Docker usa el volumen `archivos` |
| `CORS_ORIGEN` | `https://dominio-del-sistema` (obligatorio) |
| `SWAGGER_HABILITADO` | `false` (poner `true` solo para revisar la API en `/docs`) |

## 3. Instalación

```bash
# 1. Descomprimir el zip y entrar a la carpeta
unzip sistema-egresados.zip -d sistema-egresados
cd sistema-egresados

# 2. Configuración (ver sección 2)
cp backend/.env.production.example backend/.env.production
nano backend/.env.production            # completar TODOS los valores CAMBIAR_...

# 3. Construir y levantar
docker compose up -d --build

# 4. Revisar que arrancó
docker compose ps                       # los tres en estado "running" / "healthy"
docker compose logs -f backend          # debe decir "Entorno: producción" y "API escuchando"

# 5. Solo la primera vez: crea las especialidades y la cuenta de Jefatura
docker compose exec backend npm run prisma:seed
```

La página queda en `http://IP-del-servidor:8080`. Para usar otro puerto: `PUERTO_WEB=8090 docker compose up -d`.

## 4. HTTPS y dominio

El contenedor `frontend` escucha en HTTP. El proxy del servidor recibe el HTTPS y reenvía todo al puerto 8080. Ejemplo con Nginx en el servidor:

```nginx
server {
    listen 443 ssl;
    server_name dominio-del-sistema;
    # ssl_certificate ... (por ejemplo con certbot)

    client_max_body_size 12m;                 # PDF de informes de hasta 10 MB

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

## 5. Actualizar a una versión nueva

Se recibe un .zip nuevo. Se reemplaza la carpeta del proyecto **conservando `backend/.env.production`** y se ejecuta:

```bash
docker compose up -d --build
```

Las migraciones nuevas se aplican solas al reiniciar el backend. Los datos (base y archivos) quedan en los volúmenes y no se pierden.

## 6. Agregar el correo (SMTP) después

Si al instalar todavía no están las credenciales del correo, deja `SMTP_HOST` vacío. La API arranca igual y avisa en el log `Envío de correos DESACTIVADO`. Cuando lleguen:

1. Completar `SMTP_HOST`, `SMTP_PUERTO`, `SMTP_SEGURO`, `SMTP_USUARIO`, `SMTP_CONTRASENA` y `SMTP_REMITENTE` en `backend/.env.production`.
2. Ejecutar `docker compose up -d` (no hace falta `--build`).
3. Revisar que `docker compose logs backend` diga `Conexión SMTP verificada`.

Mientras no haya correo, al registrar un egresado la plataforma muestra su contraseña temporal para entregarla por otro medio. Cuando el correo ya funcione, Secretaría puede reenviar el acceso a los egresados que aún no han ingresado (envío masivo de accesos pendientes).

## 7. Comandos útiles

| Para | Comando |
|---|---|
| Ver estado | `docker compose ps` |
| Ver logs | `docker compose logs -f backend` (o `frontend`, `db`) |
| Reiniciar | `docker compose restart` |
| Aplicar un cambio en `backend/.env.production` | `docker compose up -d` (recrea el contenedor con los valores nuevos; `restart` **no** los vuelve a leer) |
| Detener | `docker compose down` (los datos se conservan) |
| Consola MySQL | `docker compose exec db mysql -u root -p sistema_egresados` |

> Nunca usar `docker compose down -v`: el `-v` borra los volúmenes, es decir, la base de datos y los archivos subidos.

## 8. Respaldos

```bash
# Base de datos
docker compose exec db sh -c 'mysqldump -u root -p"$MYSQL_ROOT_PASSWORD" sistema_egresados' > respaldo-$(date +%F).sql

# Archivos subidos (PDF, evidencias, imágenes)
docker run --rm -v sistema-egresados_archivos:/datos -v "$PWD":/respaldo alpine \
  tar czf /respaldo/archivos-$(date +%F).tar.gz -C /datos .
```

Restaurar la base: `docker compose exec -T db sh -c 'mysql -u root -p"$MYSQL_ROOT_PASSWORD" sistema_egresados' < respaldo.sql`

Se recomienda programar ambos respaldos con `cron`.

---

## 9. Después de instalar

1. Entrar con `ADMIN_CORREO` / `ADMIN_CONTRASENA` y cambiar la contraseña desde **Ajustes**.
2. Borrar `ADMIN_CONTRASENA` de `backend/.env.production` (solo se usa en el seed).
3. Crear las cuentas de Secretaría desde **Jefatura → Funcionarios**.

## 10. Lista de verificación

- [ ] `backend/.env.production` completo y fuera de git.
- [ ] El log del backend dice `Entorno: producción (variables de .env.production)`.
- [ ] El log dice `Conexión SMTP verificada` (cuando esté la cuenta de correo).
- [ ] Se puede iniciar sesión, subir un PDF de informe y una imagen de oferta.
- [ ] La página abre con HTTPS y recargar en cualquier ruta (ej. `/jefatura`) no da error 404.
- [ ] Respaldos programados de la base de datos y de los archivos subidos.

## 11. Problemas comunes

| Síntoma | Causa probable |
|---|---|
| El backend se reinicia en bucle y el log dice `Configuración inválida` | Falta una variable o quedó un `CAMBIAR_...` en `.env.production` |
| `Can't reach database server at db:3306` | `DATABASE_URL` no usa el host `db`, o usuario/contraseña no coinciden con `MYSQL_USER` / `MYSQL_PASSWORD` |
| Cambié `MYSQL_PASSWORD` y ya no conecta | MySQL solo usa esas variables la primera vez. Cambiar la contraseña dentro de MySQL o recrear el volumen (se pierden los datos) |
| Error 413 al subir un PDF | Falta `client_max_body_size 12m;` en el proxy del servidor |
| Error de CORS en el navegador | `CORS_ORIGEN` no coincide exactamente con la dirección de la página (incluye `https://`) |
| No llegan los correos | `SMTP_*` vacías o incorrectas. El log del backend lo indica al arrancar |
