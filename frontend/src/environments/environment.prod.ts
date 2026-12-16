// Configuración de PRODUCCIÓN (se usa en `ng build`, configuración "production").
// Por defecto la API se sirve en el mismo dominio que el frontend, bajo /api
// (el servidor web reenvía /api al backend; ver DESPLIEGUE.md).
// Si la API queda en otro dominio, poner aquí la dirección completa, por ejemplo
// 'https://api.mi-dominio.cl/api', y agregar el dominio del frontend a CORS_ORIGEN del backend.
// No pongas contraseñas ni claves aquí: este archivo termina dentro del JavaScript público.
export const environment = {
  production: true,
  apiUrl: '/api',
};
