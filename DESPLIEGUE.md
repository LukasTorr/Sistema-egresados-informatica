# Guía de instalación con Docker

Sistema de Seguimiento de Egresados ICCI. Se levantan tres contenedores: base de datos (MySQL), API (NestJS) y página web (Angular con Nginx).
El proyecto se entrega en un archivo .zip.

## 1. Requisitos del servidor

- Linux con **Docker Engine 24+** y **Docker Compose v2** (`docker compose version`).
- Unos 2 GB de RAM libres y 5 GB de disco.

## 2. Configuración

Toda la configuración va en `backend/.env.production`, creado a partir de la plantilla `backend/.env.production.example`.
Si el equipo del proyecto ya entregó ese archivo completo, solo hay que copiarlo en `backend/`.

Valores que hay que completar (todos los que dicen `CAMBIAR_...`):

| Variable | Qué poner |
|---|---|
| `MYSQL_PASSWORD`, `MYSQL_ROOT_PASSWORD` | Contraseñas nuevas para la base de datos |
| `DATABASE_URL` | `mysql://egresados:<MYSQL_PASSWORD>@db:3306/sistema_egresados` (misma contraseña de `MYSQL_PASSWORD`, el host es `db`) |
| `JWT_SECRET` | Texto aleatorio de 32+ caracteres, por ejemplo el resultado de `openssl rand -hex 48` |
| `URL_FRONTEND` y `CORS_ORIGEN` | Dirección pública de la página, por ejemplo `https://egresados.dominio.cl` |
| `ADMIN_CORREO`, `ADMIN_CONTRASENA` | El correo del Administrador es `admin@icci.cl` por defecto. La contraseña la define el equipo del proyecto o el administrador del servidor (12 caracteres o más); el seed no acepta el valor `CAMBIAR_...` |

Las variables `SMTP_*` (correo) pueden quedar vacías: el sistema funciona igual.
La API no arranca si queda algún `CAMBIAR_...`, y el log indica qué variable falta.

## 3. Instalación

```bash
# 1. Descomprimir y entrar a la carpeta
unzip sistema-egresados.zip -d sistema-egresados
cd sistema-egresados

# 2. Crear la configuración (si no se recibió el archivo ya completo)
cp backend/.env.production.example backend/.env.production
nano backend/.env.production

# 3. Construir y levantar
docker compose up -d --build

# 4. Revisar que los tres contenedores estén corriendo
docker compose ps
docker compose logs backend            # debe decir "API escuchando"

# 5. Solo la primera vez: carga los datos iniciales del sistema
docker compose exec backend npm run prisma:seed
```

La página queda en `http://IP-del-servidor:8080`.
Para usar otro puerto: `PUERTO_WEB=8090 docker compose up -d`.

**HTTPS:** el contenedor responde en HTTP por el puerto 8080. El dominio y el certificado se configuran en el proxy o servidor web que ya use el servidor, apuntando a ese puerto (con `client_max_body_size 12m` o equivalente, para subir PDF de hasta 10 MB).

## 4. Actualizar a una versión nueva

**Antes de actualizar, respaldar la base de datos.** Al arrancar, el backend aplica las migraciones nuevas
y algunas modifican datos (por ejemplo, la de correo único elimina los correos adicionales de cada egresado).
Con los contenedores de la versión actual corriendo:

```bash
docker compose exec db sh -c 'exec mysqldump -u root -p"$MYSQL_ROOT_PASSWORD" --single-transaction --routines --triggers --default-character-set=utf8mb4 "$MYSQL_DATABASE"' > respaldo-$(date +%F).sql
```

Revisar que el archivo `respaldo-AAAA-MM-DD.sql` no esté vacío y guardarlo fuera de la carpeta del sistema.

Luego reemplazar la carpeta con el contenido del zip nuevo, **conservando `backend/.env.production`**, y ejecutar:

```bash
docker compose up -d --build
docker compose logs backend            # debe decir "API escuchando"; si una migración falla, el log lo indica
```

Los datos quedan guardados en volúmenes de Docker y no se pierden.
Si hubiera que volver atrás, el respaldo se restaura con:

```bash
docker compose exec -T db sh -c 'exec mysql -u root -p"$MYSQL_ROOT_PASSWORD" "$MYSQL_DATABASE"' < respaldo-AAAA-MM-DD.sql
```

## 5. Comandos útiles

| Para | Comando |
|---|---|
| Ver estado | `docker compose ps` |
| Ver logs | `docker compose logs -f backend` |
| Aplicar un cambio en `backend/.env.production` | `docker compose up -d` |
| Detener | `docker compose down` |

> No usar `docker compose down -v`: borra la base de datos y los archivos subidos.
