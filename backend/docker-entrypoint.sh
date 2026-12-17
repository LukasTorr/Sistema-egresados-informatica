#!/bin/sh
set -e

# Aplica las migraciones pendientes antes de iniciar (no borra datos).
# Para omitirlo: MIGRAR_AL_INICIAR=false
if [ "${MIGRAR_AL_INICIAR:-true}" = "true" ]; then
  echo "Aplicando migraciones de la base de datos..."
  npx prisma migrate deploy
fi

exec "$@"
