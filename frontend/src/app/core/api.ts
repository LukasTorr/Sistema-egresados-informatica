import { environment } from '../../environments/environment';

/** Dirección base de la API; cambia según el entorno (src/environments). */
export const API_URL = environment.apiUrl;

export function mensajeError(err: any, porDefecto: string): string {
  const msg = err?.error?.message;
  if (Array.isArray(msg)) return msg.join('. ');
  if (typeof msg === 'string') return msg;
  if (err?.status === 0) return 'No se pudo conectar con el servidor. ¿Está corriendo el backend?';
  return porDefecto;
}
