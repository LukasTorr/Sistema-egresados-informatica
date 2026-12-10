export type EstadoLaboralMetrica =
  | 'EMPLEADO'
  | 'INDEPENDIENTE'
  | 'DESEMPLEADO'
  | 'ESTUDIANDO'
  | 'OTRO'
  | null;

export type RangoSueldoMetrica =
  | 'MENOS_500K'
  | 'ENTRE_500K_1M'
  | 'ENTRE_1M_1_5M'
  | 'ENTRE_1_5M_2M'
  | 'ENTRE_2M_3M'
  | 'MAS_3M'
  | 'NO_INFORMA';

export interface MetricasEgresados {
  total_egresados: number;
  perfiles_completos: number;
  porcentaje_perfiles_completos: number;
  con_situacion_laboral: number;
  porcentaje_empleabilidad: number;
  participantes_actividades: number;
  porcentaje_participacion: number;
  egresados_encuestados: number;
  porcentaje_respuesta_encuestas: number;
  informes_cierre: number;
  asistencia_promedio: number;
  demografia: {
    por_especialidad: { especialidad: string; cantidad: number }[];
    por_anio_egreso: { anio_egreso: number | null; etiqueta: string; cantidad: number }[];
    por_ciudad: { ciudad: string; cantidad: number }[];
  };
  empleabilidad: {
    total_egresados: number;
    por_estado_actual: {
      estado_laboral: EstadoLaboralMetrica;
      etiqueta: string;
      cantidad: number;
      porcentaje: number;
    }[];
  };
  sueldos: {
    total_con_situacion_actual: number;
    con_dato: number;
    porcentaje_con_dato: number;
    sin_dato: number;
    porcentaje_sin_dato: number;
    distribucion_por_rango: {
      rango_sueldo: RangoSueldoMetrica;
      etiqueta: string;
      cantidad: number;
      porcentaje: number;
    }[];
  };
  contactabilidad: {
    total_egresados: number;
    con_correo: number;
    porcentaje_con_correo: number;
    con_telefono: number;
    porcentaje_con_telefono: number;
    con_dato_contacto: number;
    porcentaje_con_dato_contacto: number;
    perfiles_actualizados_12_meses: number;
    porcentaje_actualizados_12_meses: number;
  };
  participacion: {
    actividades_recientes: {
      id_actividad: number;
      nombre: string;
      fecha_inicio: string;
      total_inscritos: number;
      total_asistentes: number;
      respuestas_encuestas_internas: number;
    }[];
  };
}
