import { ApiProperty } from '@nestjs/swagger';
import { EstadoLaboral, RangoSueldo } from '@prisma/client';

class ConteoEspecialidadDto {
  @ApiProperty({ example: 'Ingeniería Civil en Computación e Informática' })
  especialidad!: string;

  @ApiProperty({ example: 120 })
  cantidad!: number;
}

class ConteoAnioEgresoDto {
  @ApiProperty({ type: Number, nullable: true, example: 2020 })
  anio_egreso!: number | null;

  @ApiProperty({ example: '2020', description: '“Sin especificar” cuando anio_egreso es null' })
  etiqueta!: string;

  @ApiProperty({ example: 20 })
  cantidad!: number;
}

class ConteoCiudadDto {
  @ApiProperty({ example: 'Arica' })
  ciudad!: string;

  @ApiProperty({ example: 80 })
  cantidad!: number;
}

class DistribucionLaboralDto {
  @ApiProperty({ enum: Object.values(EstadoLaboral), nullable: true, description: 'null representa Sin informar' })
  estado_laboral!: EstadoLaboral | null;

  @ApiProperty({ example: 'Empleado' })
  etiqueta!: string;

  @ApiProperty({ example: 80 })
  cantidad!: number;

  @ApiProperty({ example: 40, description: 'Porcentaje sobre el total de egresados' })
  porcentaje!: number;
}

class DistribucionSueldoDto {
  @ApiProperty({ enum: Object.values(RangoSueldo) })
  rango_sueldo!: RangoSueldo;

  @ApiProperty({ example: '$500 mil a $1 millón' })
  etiqueta!: string;

  @ApiProperty({ example: 35 })
  cantidad!: number;

  @ApiProperty({ example: 25, description: 'Porcentaje sobre egresados con situación laboral actual' })
  porcentaje!: number;
}

class ActividadRecienteDto {
  @ApiProperty({ example: 4 })
  id_actividad!: number;

  @ApiProperty({ example: 'Encuentro de egresados' })
  nombre!: string;

  @ApiProperty({ type: Date })
  fecha_inicio!: Date;

  @ApiProperty({ example: 50 })
  total_inscritos!: number;

  @ApiProperty({ example: 35 })
  total_asistentes!: number;

  @ApiProperty({ example: 20, description: 'Respuestas en encuestas con modalidad PLATAFORMA' })
  respuestas_encuestas_internas!: number;
}

class DemografiaEgresadosDto {
  @ApiProperty({ type: [ConteoEspecialidadDto] })
  por_especialidad!: ConteoEspecialidadDto[];

  @ApiProperty({ type: [ConteoAnioEgresoDto] })
  por_anio_egreso!: ConteoAnioEgresoDto[];

  @ApiProperty({ type: [ConteoCiudadDto] })
  por_ciudad!: ConteoCiudadDto[];
}

class EmpleabilidadEgresadosDto {
  @ApiProperty({ example: 200 })
  total_egresados!: number;

  @ApiProperty({ type: [DistribucionLaboralDto] })
  por_estado_actual!: DistribucionLaboralDto[];
}

class SueldosEgresadosDto {
  @ApiProperty({ example: 150 })
  total_con_situacion_actual!: number;

  @ApiProperty({ example: 80 })
  con_dato!: number;

  @ApiProperty({ example: 53 })
  porcentaje_con_dato!: number;

  @ApiProperty({ example: 70, description: 'Incluye nulos y el valor explícito NO_INFORMA' })
  sin_dato!: number;

  @ApiProperty({ example: 47 })
  porcentaje_sin_dato!: number;

  @ApiProperty({ type: [DistribucionSueldoDto] })
  distribucion_por_rango!: DistribucionSueldoDto[];
}

class ParticipacionEgresadosDto {
  @ApiProperty({ type: [ActividadRecienteDto], description: 'Hasta 12 actividades iniciadas más recientes' })
  actividades_recientes!: ActividadRecienteDto[];
}

class ContactabilidadEgresadosDto {
  @ApiProperty({ example: 200 })
  total_egresados!: number;

  @ApiProperty({ example: 160 })
  con_correo!: number;

  @ApiProperty({ example: 80, description: 'Porcentaje sobre egresados incluidos en el filtro' })
  porcentaje_con_correo!: number;

  @ApiProperty({ example: 150 })
  con_telefono!: number;

  @ApiProperty({ example: 75, description: 'Porcentaje sobre egresados incluidos en el filtro' })
  porcentaje_con_telefono!: number;

  @ApiProperty({ example: 180 })
  con_dato_contacto!: number;

  @ApiProperty({ example: 90, description: 'Tiene al menos un correo o teléfono registrado' })
  porcentaje_con_dato_contacto!: number;

  @ApiProperty({ example: 70, description: 'fecha_actualizacion dentro de los últimos 12 meses' })
  perfiles_actualizados_12_meses!: number;

  @ApiProperty({ example: 35, description: 'Porcentaje sobre egresados incluidos en el filtro' })
  porcentaje_actualizados_12_meses!: number;
}

export class MetricasEgresadosRespuestaDto {
  @ApiProperty({ example: 500 })
  total_egresados!: number;

  @ApiProperty({ example: 320 })
  perfiles_completos!: number;

  @ApiProperty({ example: 64 })
  porcentaje_perfiles_completos!: number;

  @ApiProperty({ example: 400 })
  con_situacion_laboral!: number;

  @ApiProperty({ example: 70 })
  porcentaje_empleabilidad!: number;

  @ApiProperty({ example: 100 })
  participantes_actividades!: number;

  @ApiProperty({ example: 20 })
  porcentaje_participacion!: number;

  @ApiProperty({ example: 80 })
  egresados_encuestados!: number;

  @ApiProperty({ example: 16 })
  porcentaje_respuesta_encuestas!: number;

  @ApiProperty({ example: 8 })
  informes_cierre!: number;

  @ApiProperty({ example: 72 })
  asistencia_promedio!: number;

  @ApiProperty({ type: DemografiaEgresadosDto })
  demografia!: DemografiaEgresadosDto;

  @ApiProperty({ type: EmpleabilidadEgresadosDto })
  empleabilidad!: EmpleabilidadEgresadosDto;

  @ApiProperty({ type: SueldosEgresadosDto })
  sueldos!: SueldosEgresadosDto;

  @ApiProperty({ type: ParticipacionEgresadosDto })
  participacion!: ParticipacionEgresadosDto;

  @ApiProperty({ type: ContactabilidadEgresadosDto })
  contactabilidad!: ContactabilidadEgresadosDto;
}
