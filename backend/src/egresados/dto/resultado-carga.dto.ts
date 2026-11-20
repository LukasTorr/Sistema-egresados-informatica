import { ApiProperty } from '@nestjs/swagger';

export class ErrorFilaDto {
  @ApiProperty({ description: 'Número de fila en el archivo (la fila 1 es el encabezado)' })
  fila: number;

  @ApiProperty({ nullable: true })
  rut: string | null;

  @ApiProperty({ type: [String] })
  errores: string[];
}

export class AccesoNoEnviadoDto {
  @ApiProperty() fila: number;
  @ApiProperty() rut: string;
  @ApiProperty() correo: string;
}

export class ResultadoCargaDto {
  @ApiProperty({ description: 'true si fue una simulación y no se guardó nada' })
  simulacion: boolean;

  @ApiProperty() total_filas: number;
  @ApiProperty() insertados: number;
  @ApiProperty() con_errores: number;

  @ApiProperty({ type: [ErrorFilaDto] })
  errores: ErrorFilaDto[];

  @ApiProperty({ description: 'Cuentas creadas con contraseña temporal (egresados con correo)' })
  cuentas_creadas: number;

  @ApiProperty({ description: 'Correos con la contraseña temporal que se enviaron' })
  correos_enviados: number;

  @ApiProperty({
    type: [AccesoNoEnviadoDto],
    description:
      'Egresados con cuenta creada a los que no se pudo enviar el correo (por ejemplo, SMTP sin configurar). ' +
      'Se les puede reenviar con POST /egresados/{id}/acceso.',
  })
  accesos_no_enviados: AccesoNoEnviadoDto[];
}
