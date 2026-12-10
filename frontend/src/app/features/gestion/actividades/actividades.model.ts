export type TipoActividad =
  | 'ENCUENTRO_EGRESADOS'
  | 'CHARLA'
  | 'TALLER'
  | 'SEMINARIO'
  | 'FERIA_LABORAL'
  | 'OTRO';

export const TIPOS_ACTIVIDAD: { valor: TipoActividad; etiqueta: string }[] = [
  { valor: 'ENCUENTRO_EGRESADOS', etiqueta: 'Encuentro de egresados' },
  { valor: 'CHARLA', etiqueta: 'Charla' },
  { valor: 'TALLER', etiqueta: 'Taller' },
  { valor: 'SEMINARIO', etiqueta: 'Seminario' },
  { valor: 'FERIA_LABORAL', etiqueta: 'Feria laboral' },
  { valor: 'OTRO', etiqueta: 'Otro' },
];

export function etiquetaTipo(tipo: string): string {
  return TIPOS_ACTIVIDAD.find((t) => t.valor === tipo)?.etiqueta ?? tipo;
}

export function fechaHora(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('es-CL', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Convierte una fecha ISO al formato que espera <input type="datetime-local">. */
export function aInputFecha(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

export interface EncuestaResumen {
  id_encuesta: number;
  titulo: string;
  modalidad: 'PLATAFORMA' | 'FORMS';
  url_forms: string | null;
  activa: boolean;
}

export interface SesionActividad {
  id_sesion: number;
  titulo: string;
  fecha_inicio: string;
  fecha_termino: string | null;
  lugar: string | null;
  codigo_asistencia?: string;
  asistio?: boolean;
  total_asistentes?: number;
}

export interface Actividad {
  id_actividad: number;
  nombre: string;
  objetivo: string;
  descripcion: string | null;
  tipo: TipoActividad;
  lugar: string | null;
  fecha_inicio: string;
  fecha_termino: string | null;
  cupo: number | null;
  sesiones: SesionActividad[];
  cupos_disponibles: number | null;
  encuestas: EncuestaResumen[];
  total_inscritos: number;
  codigo_asistencia?: string | null;
  en_curso?: boolean;
  total_asistentes?: number;
  tiene_informe?: boolean;
  inscrito?: boolean;
  asistio?: boolean;
}
