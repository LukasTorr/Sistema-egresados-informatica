import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ModalidadEncuesta, TipoPregunta } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { Recortar, VacioComoAusente } from '../../common/transformadores';

export class PreguntaDto {
  @ApiProperty({ example: '¿Qué tan útil fue el encuentro?' })
  @Recortar()
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  enunciado: string;

  @ApiProperty({ enum: TipoPregunta, description: 'ESCALA = de 1 a 5' })
  @IsEnum(TipoPregunta)
  tipo: TipoPregunta;

  @ApiPropertyOptional({ type: [String], description: 'Obligatorio para OPCION_MULTIPLE (mínimo 2)' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  opciones?: string[];

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  obligatoria?: boolean;
}

export class CrearEncuestaDto {
  @ApiProperty({ example: 'Encuesta encuentro de egresados 2026' })
  @Recortar()
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  titulo: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Recortar()
  @IsString()
  descripcion?: string;

  @ApiProperty({
    enum: ModalidadEncuesta,
    description: 'PLATAFORMA = se responde en el sistema; FORMS = enlace a Google Forms',
  })
  @IsEnum(ModalidadEncuesta)
  modalidad: ModalidadEncuesta;

  @ApiPropertyOptional({ example: 'https://forms.gle/xxxx', description: 'Obligatorio si la modalidad es FORMS' })
  @VacioComoAusente({ ceroComoVacio: true })
  @IsOptional()
  @IsUrl({ require_protocol: true }, { message: 'url_forms debe ser un enlace válido (https://...)' })
  @MaxLength(500)
  url_forms?: string;

  @ApiPropertyOptional({ description: 'Actividad asociada, por ejemplo el encuentro anual de egresados' })
  @VacioComoAusente({ ceroComoVacio: true })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  id_actividad?: number;

  @ApiPropertyOptional({ example: '2026-12-31' })
  @VacioComoAusente({ ceroComoVacio: true })
  @IsOptional()
  @IsDateString({}, { message: 'fecha_cierre debe ser una fecha válida' })
  fecha_cierre?: string;

  @ApiPropertyOptional({ type: [PreguntaDto], description: 'Obligatorio si la modalidad es PLATAFORMA' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => PreguntaDto)
  preguntas?: PreguntaDto[];

  @ApiPropertyOptional({ default: false, description: 'Emite notificación a los egresados al publicar' })
  @IsOptional()
  @IsBoolean()
  notificar?: boolean;

  @ApiPropertyOptional({ description: 'Mensaje de la notificación; si se omite se usa la descripción o el título' })
  @IsOptional()
  @Recortar()
  @IsString()
  @MaxLength(2000)
  mensaje_notificacion?: string;

  @ApiPropertyOptional({ enum: ['TODOS', 'ASISTENTES'], default: 'TODOS' })
  @IsOptional()
  @IsIn(['TODOS', 'ASISTENTES'])
  destinatarios_notificacion?: 'TODOS' | 'ASISTENTES';
}

export class ActualizarEncuestaDto {
  @ApiPropertyOptional({ description: 'false = cerrada, los egresados ya no la ven' })
  @IsOptional()
  @IsBoolean()
  activa?: boolean;

  @ApiPropertyOptional()
  @VacioComoAusente({ ceroComoVacio: true })
  @IsOptional()
  @IsDateString()
  fecha_cierre?: string;

  @ApiPropertyOptional()
  @VacioComoAusente({ ceroComoVacio: true })
  @IsOptional()
  @IsUrl({ require_protocol: true })
  url_forms?: string;
}

export class RespuestaPreguntaDto {
  @ApiProperty()
  @IsInt()
  id_pregunta: number;

  @ApiProperty({ description: 'TEXTO: texto libre · SI_NO: "SI" o "NO" · ESCALA: "1" a "5" · OPCION_MULTIPLE: la opción' })
  @Transform(({ value }) => (value === null || value === undefined ? value : String(value).trim()))
  @IsString()
  @MaxLength(2000)
  valor: string;
}

export class ResponderEncuestaDto {
  @ApiProperty({ type: [RespuestaPreguntaDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => RespuestaPreguntaDto)
  respuestas: RespuestaPreguntaDto[];
}
