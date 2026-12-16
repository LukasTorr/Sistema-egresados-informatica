import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { config as cargarDotenv } from 'dotenv';

/**
 * Configuración por entorno.
 *
 * - Desarrollo (NODE_ENV vacío o distinto de "production"): se lee `backend/.env`
 *   (plantilla: `.env.example`).
 * - Producción (NODE_ENV=production): se lee `backend/.env.production`
 *   (plantilla: `.env.production.example`). Nunca se cae al `.env` de desarrollo.
 *
 * Las variables definidas en el sistema (PM2, Docker, panel del hosting) tienen prioridad
 * sobre las del archivo, así que en el servidor también se puede prescindir del archivo.
 */
export const ES_PRODUCCION = process.env.NODE_ENV === 'production';
export const ARCHIVO_ENTORNO = ES_PRODUCCION ? '.env.production' : '.env';
export const RUTA_ENTORNO = resolve(process.cwd(), ARCHIVO_ENTORNO);

/** Carga el archivo del entorno actual para scripts fuera de Nest (Prisma CLI y seeds). */
export function cargarEntorno(): void {
  if (existsSync(RUTA_ENTORNO)) cargarDotenv({ path: RUTA_ENTORNO });
}

/** Valores de ejemplo de las plantillas que no pueden llegar a producción. */
const SECRETOS_DE_EJEMPLO = [
  'cambia-esto-por-un-secreto-largo',
  'CAMBIAR_POR_UN_SECRETO_ALEATORIO_DE_AL_MENOS_32_CARACTERES',
];

function texto(config: Record<string, unknown>, clave: string): string {
  const valor = config[clave];
  return typeof valor === 'string' ? valor.trim() : valor == null ? '' : String(valor);
}

/**
 * Revisa las variables al iniciar (ConfigModule.validate). En desarrollo solo exige lo mínimo
 * para levantar la API; en producción además rechaza valores de ejemplo o inseguros, para que
 * un despliegue mal configurado falle al partir y no después con los usuarios.
 */
export function validarEntorno(config: Record<string, unknown>): Record<string, unknown> {
  const errores: string[] = [];

  const baseDatos = texto(config, 'DATABASE_URL');
  if (!baseDatos) errores.push('DATABASE_URL es obligatoria');
  else if (!baseDatos.startsWith('mysql://')) errores.push('DATABASE_URL debe empezar con mysql://');

  const secreto = texto(config, 'JWT_SECRET');
  if (!secreto) errores.push('JWT_SECRET es obligatoria');

  const puerto = texto(config, 'PORT');
  if (puerto && !/^\d+$/.test(puerto)) errores.push('PORT debe ser un número');

  if (ES_PRODUCCION) {
    if (secreto && (secreto.length < 32 || SECRETOS_DE_EJEMPLO.includes(secreto))) {
      errores.push('JWT_SECRET debe ser un valor aleatorio propio de al menos 32 caracteres');
    }
    const sinCompletar = ['DATABASE_URL', 'URL_FRONTEND', 'CORS_ORIGEN', 'SMTP_REMITENTE', 'CARPETA_ARCHIVOS'].filter((clave) =>
      texto(config, clave).includes('CAMBIAR'),
    );
    if (sinCompletar.length) errores.push(`Quedan valores de ejemplo (CAMBIAR...) en: ${sinCompletar.join(', ')}`);

    const frontend = texto(config, 'URL_FRONTEND');
    if (!frontend) errores.push('URL_FRONTEND es obligatoria en producción (va en los correos)');
    else if (/localhost|127\.0\.0\.1/.test(frontend)) errores.push('URL_FRONTEND no puede apuntar a localhost');

    if (!texto(config, 'CORS_ORIGEN')) {
      errores.push('CORS_ORIGEN es obligatoria en producción (dominio del frontend)');
    }
  }

  if (errores.length) {
    throw new Error(
      `Configuración inválida en ${ARCHIVO_ENTORNO} (NODE_ENV=${process.env.NODE_ENV ?? 'sin definir'}):\n- ` +
        errores.join('\n- '),
    );
  }
  return config;
}
