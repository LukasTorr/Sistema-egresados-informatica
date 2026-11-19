import { ApiPropertyOptional, PartialType, PickType } from '@nestjs/swagger';
import { EstadoPerfil } from '@prisma/client';
import { IsEnum, IsOptional } from 'class-validator';
import { DatosPersonalesDto } from './crear-egresado.dto';

export class ActualizarEgresadoDto extends PartialType(DatosPersonalesDto) {
  @ApiPropertyOptional({ enum: EstadoPerfil })
  @IsOptional()
  @IsEnum(EstadoPerfil)
  estado_perfil?: EstadoPerfil;
}

// Los datos de egreso (especialidad y años) solo los puede corregir el propio egresado
// durante el primer año desde su registro; después debe pedirlo a la Secretaría.
export const CAMPOS_EGRESO = ['id_especialidad', 'anio_ingreso', 'anio_egreso'] as const;

export class ActualizarMiPerfilDto extends PartialType(
  PickType(DatosPersonalesDto, ['ciudad_residencia', 'apellido_materno', ...CAMPOS_EGRESO] as const),
) {}
