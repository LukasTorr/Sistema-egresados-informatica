/** Formatos de fecha y número usados en toda la interfaz (es-CL). */

const LOCALE = 'es-CL';

/** 5 dic 2026 */
export function fechaCorta(iso: string | Date | null | undefined): string {
  return iso ? new Date(iso).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
}

/** 5 de diciembre de 2026 */
export function fechaLarga(iso: string | Date | null | undefined): string {
  return iso ? new Date(iso).toLocaleDateString(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' }) : '—';
}

/** 1.234 */
export function numero(valor: number): string {
  return valor.toLocaleString(LOCALE);
}
