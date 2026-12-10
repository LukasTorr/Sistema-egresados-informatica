export type TipoOferta = 'EMPLEO' | 'PRACTICA' | 'PART_TIME' | 'FREELANCE';
export type OrigenOferta = 'INTERNA' | 'EMPRESA' | 'EXTERNA';

export const TIPOS_OFERTA: { valor: TipoOferta; etiqueta: string }[] = [
  { valor: 'PRACTICA', etiqueta: 'Práctica' },
  { valor: 'EMPLEO', etiqueta: 'Empleo' },
  { valor: 'PART_TIME', etiqueta: 'Part-time' },
  { valor: 'FREELANCE', etiqueta: 'Freelance' },
];

export const ORIGENES_OFERTA: { valor: OrigenOferta; etiqueta: string }[] = [
  { valor: 'EMPRESA', etiqueta: 'Enviada por una empresa' },
  { valor: 'INTERNA', etiqueta: 'Universidad / departamento' },
  { valor: 'EXTERNA', etiqueta: 'Portal externo' },
];

export function etiquetaTipoOferta(tipo: string): string {
  return TIPOS_OFERTA.find((t) => t.valor === tipo)?.etiqueta ?? tipo;
}

export interface Oferta {
  id_oferta: number;
  titulo: string;
  empresa: string;
  descripcion: string | null;
  requisitos: string | null;
  ubicacion: string | null;
  tipo: TipoOferta;
  origen: OrigenOferta;
  url_postulacion: string | null;
  correo_contacto: string | null;
  imagen_archivo: string | null;
  activa: boolean;
  vigente: boolean;
  fecha_publicacion: string;
  fecha_cierre: string | null;
  funcionario: { nombres: string; apellido_paterno: string } | null;
}

export interface PaginaOfertas {
  total: number;
  pagina: number;
  total_paginas: number;
  datos: Oferta[];
}

/** El plazo se guarda como fecha (sin hora): se muestra sin desfase de zona horaria. */
export function fechaPlazo(iso: string | null): string {
  if (!iso) return 'Sin plazo';
  const [a, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(a, m - 1, d).toLocaleDateString('es-CL', { day: 'numeric', month: 'long', year: 'numeric' });
}

/** Días que quedan para postular (0 = vence hoy). */
export function diasRestantes(iso: string | null): number | null {
  if (!iso) return null;
  const [a, m, d] = iso.slice(0, 10).split('-').map(Number);
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  return Math.round((new Date(a, m - 1, d).getTime() - hoy.getTime()) / 86_400_000);
}
