export const DURACION_POR_DEFECTO_ACTIVIDAD_MS = 4 * 60 * 60 * 1000;

export function fechaTerminoActividad(actividad: {
  fecha_inicio: Date;
  fecha_termino: Date | null;
  sesiones?: { fecha_inicio: Date; fecha_termino: Date | null }[];
}): Date {
  if (actividad.sesiones?.length) {
    return actividad.sesiones.reduce((ultimo, sesion) => {
      const termino =
        sesion.fecha_termino ??
        new Date(sesion.fecha_inicio.getTime() + DURACION_POR_DEFECTO_ACTIVIDAD_MS);
      return termino > ultimo ? termino : ultimo;
    }, new Date(0));
  }
  return (
    actividad.fecha_termino ??
    new Date(actividad.fecha_inicio.getTime() + DURACION_POR_DEFECTO_ACTIVIDAD_MS)
  );
}
