import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { Sexo } from '@prisma/client';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
  Max,
  MaxLength,
  Matches,
  Min,
  ValidateNested,
} from 'class-validator';
import { IsRut } from '../../common/validators/rut.validator';
import { CorreoDto, TelefonoDto } from './contacto.dto';
import { SituacionLaboralDto } from './situacion-laboral.dto';
import { Recortar, RutNormalizado } from '../../common/transformadores';

const ANIO_MAX = new Date().getFullYear() + 1;

export class DatosPersonalesDto {
  @ApiProperty({ example: '12.345.678-5', description: 'Se guarda como 12345678-5' })
  @RutNormalizado()
  @IsRut()
  rut: string;

  @ApiProperty({ example: 'Juan Andrés' })
  @Recortar()
  @IsString()
  @IsNotEmpty({ message: 'nombres es obligatorio' })
  @MaxLength(100)
  nombres: string;

  @ApiProperty({ example: 'Pérez' })
  @Recortar()
  @IsString()
  @IsNotEmpty({ message: 'apellido_paterno es obligatorio' })
  @MaxLength(60)
  apellido_paterno: string;

  @ApiPropertyOptional({ example: 'González' })
  @IsOptional()
  @Recortar()
  @IsString()
  @MaxLength(60)
  apellido_materno?: string;

  @ApiPropertyOptional({ enum: Sexo })
  @IsOptional()
  @IsEnum(Sexo)
  sexo?: Sexo;

  @ApiPropertyOptional({ example: '1998-05-21', description: 'Fecha de nacimiento en formato AAAA-MM-DD' })
  @IsOptional()
  @IsDateString({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  fecha_nacimiento?: string;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  id_carrera?: number;

  @ApiPropertyOptional({ example: 'CL', description: 'País de residencia (código ISO de 2 letras, de /ubicaciones/paises)' })
  @IsOptional()
  @Recortar()
  @IsString()
  @Length(2, 2)
  pais_residencia?: string;

  @ApiPropertyOptional({ example: '16', description: 'Código de región del catálogo local para el país' })
  @IsOptional()
  @Recortar()
  @IsString()
  @MaxLength(20)
  region_residencia?: string | null;

  @ApiPropertyOptional({ example: 'Concepción', description: 'Debe existir en /ubicaciones/ciudades salvo que localidad_otra sea true' })
  @IsOptional()
  @Recortar()
  @IsString()
  @MaxLength(100)
  ciudad_residencia?: string;

  @ApiPropertyOptional({ description: 'true si la ciudad no está en el catálogo; queda pendiente de revisión por el personal' })
  @IsOptional()
  @IsBoolean()
  localidad_otra?: boolean;

  @ApiPropertyOptional({ example: 2018 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1950)
  @Max(ANIO_MAX)
  anio_ingreso?: number;

  @ApiPropertyOptional({ example: 2024 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1950)
  @Max(ANIO_MAX)
  anio_egreso?: number;

  @ApiPropertyOptional({ example: 2024, description: 'Año de titulación, independiente del año de egreso' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1950)
  @Max(ANIO_MAX)
  anio_titulacion?: number;

  @ApiPropertyOptional({ example: '2024-12-10', description: 'Fecha de titulación en formato AAAA-MM-DD' })
  @IsOptional()
  @IsDateString({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  fecha_titulacion?: string;
}

export class CrearEgresadoDto extends DatosPersonalesDto {
  @ApiPropertyOptional({
    type: [CorreoDto],
    description: 'Se exige al menos un correo o un teléfono',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(1, { message: 'Solo se permite un correo por egresado' })
  @ValidateNested({ each: true })
  @Type(() => CorreoDto)
  correos?: CorreoDto[];

  @ApiPropertyOptional({ type: [TelefonoDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @ValidateNested({ each: true })
  @Type(() => TelefonoDto)
  telefonos?: TelefonoDto[];

  @ApiProperty({ type: SituacionLaboralDto, description: 'Situación laboral actual (obligatoria)' })
  @ValidateNested()
  @Type(() => SituacionLaboralDto)
  situacion_laboral: SituacionLaboralDto;
}
