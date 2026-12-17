import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CanalComunicacion, TipoDestinoNotificacion } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import { IsEnum, IsInt, IsNotEmpty, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { Recortar } from '../../common/transformadores';

const sinFiltro = ({ value }) => (value === 0 || value === '0' || value === '' || value === null ? undefined : value);

export class CrearComunicacionDto {
  @ApiProperty({ example: 'Encuentro de egresados 2026' })
  @Recortar()
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  titulo: string;

  @ApiProperty({ example: 'Los invitamos al encuentro anual el 15 de noviembre en el auditorio...' })
  @Recortar()
  @IsString()
  @IsNotEmpty()
  contenido: string;

  @ApiPropertyOptional({
    enum: CanalComunicacion,
    default: CanalComunicacion.PORTAL,
    description:
      'PORTAL publica en el sistema. CORREO o PORTAL_Y_CORREO además envía el aviso al correo principal de cada ' +
      'destinatario (requiere configurar SMTP en el .env).',
  })
  @IsOptional()
  @IsEnum(CanalComunicacion)
  canal?: CanalComunicacion;

  @ApiPropertyOptional({ example: 1, description: 'Solo para egresados de esta carrera (vacío o 0 = todas)' })
  @Transform(sinFiltro)
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  id_carrera?: number;

  @ApiPropertyOptional({ example: 2018, description: 'Desde este año de titulación, inclusive (vacío = sin límite)' })
  @Transform(sinFiltro)
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1950)
  anio_titulacion_desde?: number;

  @ApiPropertyOptional({ example: 2024, description: 'Hasta este año de titulación, inclusive (vacío = sin límite)' })
  @Transform(sinFiltro)
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1950)
  anio_titulacion_hasta?: number;

  @ApiPropertyOptional({ enum: TipoDestinoNotificacion, default: TipoDestinoNotificacion.GENERAL })
  @IsOptional()
  @IsEnum(TipoDestinoNotificacion)
  tipo_destino?: TipoDestinoNotificacion;

  @ApiPropertyOptional({
    example: 12,
    description: 'ID del recurso al que lleva la notificación; obligatorio salvo destino GENERAL.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  id_destino?: number;
}
