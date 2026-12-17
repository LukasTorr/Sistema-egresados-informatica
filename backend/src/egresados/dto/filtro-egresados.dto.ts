import { ApiPropertyOptional } from '@nestjs/swagger';
import { EstadoLaboral, EstadoPerfil } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsEnum, IsInt, IsOptional, IsString } from 'class-validator';
import { PaginacionDto } from '../../common/utils/paginacion.dto';

export class FiltroEgresadosDto extends PaginacionDto {
  @ApiPropertyOptional({ description: 'Busca por RUT, nombres o apellidos' })
  @IsOptional()
  @IsString()
  busqueda?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  id_carrera?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  anio_titulacion?: number;

  @ApiPropertyOptional({ description: 'Año de titulación desde (inclusive)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  anio_titulacion_desde?: number;

  @ApiPropertyOptional({ description: 'Año de titulación hasta (inclusive)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  anio_titulacion_hasta?: number;

  @ApiPropertyOptional({ description: 'Filtrar localidades pendientes de revisión', type: Boolean })
  @IsOptional()
  @Transform(({ value }) => value === 'true' ? true : value === 'false' ? false : value)
  @IsBoolean()
  localidad_pendiente_revision?: boolean;

  @ApiPropertyOptional({ enum: EstadoLaboral, description: 'Según la situación laboral actual' })
  @IsOptional()
  @IsEnum(EstadoLaboral)
  estado_laboral?: EstadoLaboral;

  @ApiPropertyOptional({ enum: EstadoPerfil })
  @IsOptional()
  @IsEnum(EstadoPerfil)
  estado_perfil?: EstadoPerfil;
}
