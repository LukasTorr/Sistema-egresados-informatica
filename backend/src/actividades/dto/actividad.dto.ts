import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { TipoActividad, TipoArchivoInforme } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { IsRut } from '../../common/validators/rut.validator';
import { Recortar, Mayusculas, RutNormalizado, VacioComoAusente } from '../../common/transformadores';

export class CrearActividadDto {
  @ApiProperty({ example: 'Encuentro de egresados 2026' })
  @Recortar()
  @IsString()
  @IsNotEmpty({ message: 'El nombre de la actividad es obligatorio' })
  @MaxLength(150)
  nombre: string;

  @ApiProperty({ example: 'Reencontrar a las generaciones de egresados y levantar información de empleabilidad.' })
  @Recortar()
  @IsString()
  @IsNotEmpty({ message: 'El objetivo de la actividad es obligatorio' })
  objetivo: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Recortar()
  @IsString()
  descripcion?: string;

  @ApiProperty({ enum: TipoActividad, example: TipoActividad.ENCUENTRO_EGRESADOS })
  @IsEnum(TipoActividad)
  tipo: TipoActividad;

  @ApiPropertyOptional({ example: 'Auditorio DICI, Campus Saucache' })
  @IsOptional()
  @Recortar()
  @IsString()
  @MaxLength(150)
  lugar?: string;

  @ApiProperty({ example: '2026-12-05T18:00:00' })
  @IsDateString({}, { message: 'fecha_inicio debe ser una fecha válida' })
  fecha_inicio: string;

  @ApiPropertyOptional({ example: '2026-12-05T21:00:00' })
  @VacioComoAusente()
  @IsOptional()
  @IsDateString({}, { message: 'fecha_termino debe ser una fecha válida' })
  fecha_termino?: string;

  @ApiPropertyOptional({ example: 80, description: 'Máximo de inscritos. Vacío = sin límite' })
  @VacioComoAusente()
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'El cupo debe ser un número entero' })
  @Min(1, { message: 'El cupo debe ser al menos 1' })
  @Max(10000, { message: 'El cupo no puede superar 10.000' })
  cupo?: number;
}

export class ActualizarActividadDto extends PartialType(CrearActividadDto) {}

export class RegistrarAsistenciaDto {
  @ApiProperty({ example: '12.345.678-5', description: 'RUT del egresado' })
  @RutNormalizado()
  @IsRut()
  rut: string;

  @ApiPropertyOptional({ default: true, description: 'false = solo inscrito, aún no asiste' })
  @IsOptional()
  @IsBoolean()
  asistio?: boolean;
}

export class AsistenciaConCodigoDto {
  @ApiProperty({ example: 'K7P2QX', description: 'Código que entrega el personal durante la actividad' })
  @Mayusculas()
  @IsString()
  @Matches(/^[A-Z0-9]{6}$/, { message: 'El código de asistencia tiene 6 letras o números' })
  codigo: string;
}

export class MarcarAsistenciaDto {
  @ApiProperty()
  @IsBoolean()
  asistio: boolean;
}

export class InformeCierreDto {
  @ApiPropertyOptional({ description: 'Si se omite se usa el objetivo de la actividad' })
  @IsOptional()
  @Recortar()
  @IsString()
  objetivo?: string;

  @ApiProperty({ description: 'Flujo de la actividad: etapas, programa y cómo se desarrolló' })
  @Recortar()
  @IsString()
  @IsNotEmpty({ message: 'El flujo de la actividad es obligatorio' })
  flujo: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Recortar()
  @IsString()
  resultados?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Recortar()
  @IsString()
  observaciones?: string;
}

export class SubirArchivoInformeDto {
  @ApiProperty({ enum: TipoArchivoInforme, description: 'INFORME (PDF) o EVIDENCIA (PDF, imagen, CSV o Excel)' })
  @IsEnum(TipoArchivoInforme)
  tipo: TipoArchivoInforme;

  @ApiPropertyOptional({ maxLength: 255 })
  @IsOptional()
  @Recortar()
  @IsString()
  @MaxLength(255)
  descripcion?: string;
}
