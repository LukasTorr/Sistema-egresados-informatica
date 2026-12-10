import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { OrigenOferta, TipoOferta } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
} from 'class-validator';
import { PaginacionDto } from '../../common/utils/paginacion.dto';
import { Recortar, VacioComoAusente } from '../../common/transformadores';

export class CrearOfertaDto {
  @ApiProperty({ example: 'Práctica profesional en desarrollo web' })
  @Recortar()
  @IsString()
  @IsNotEmpty({ message: 'El título de la oferta es obligatorio' })
  @MaxLength(150, { message: 'El título no puede superar los 150 caracteres' })
  titulo: string;

  @ApiProperty({ example: 'Empresa Ejemplo SpA' })
  @Recortar()
  @IsString()
  @IsNotEmpty({ message: 'La empresa es obligatoria' })
  @MaxLength(150, { message: 'El nombre de la empresa no puede superar los 150 caracteres' })
  empresa: string;

  @ApiProperty({ enum: TipoOferta, example: TipoOferta.PRACTICA })
  @IsEnum(TipoOferta, { message: 'Tipo de oferta no válido' })
  tipo: TipoOferta;

  @ApiPropertyOptional({ enum: OrigenOferta, default: OrigenOferta.EMPRESA })
  @IsOptional()
  @IsEnum(OrigenOferta, { message: 'Origen de la oferta no válido' })
  origen?: OrigenOferta;

  @ApiPropertyOptional({ description: 'Funciones, beneficios y otros detalles' })
  @VacioComoAusente()
  @IsOptional()
  @IsString()
  descripcion?: string;

  @ApiProperty({ example: 'Conocimientos de Angular y bases de datos SQL' })
  @Recortar()
  @IsString()
  @IsNotEmpty({ message: 'Los requisitos son obligatorios' })
  requisitos: string;

  @ApiPropertyOptional({ example: 'Arica (híbrido)' })
  @VacioComoAusente()
  @IsOptional()
  @IsString()
  @MaxLength(150)
  ubicacion?: string;

  @ApiProperty({ example: '2026-12-15', description: 'Plazo para postular' })
  @IsDateString({}, { message: 'El plazo de postulación debe ser una fecha válida' })
  fecha_cierre: string;

  @ApiPropertyOptional({ example: 'https://empresa.cl/trabaja-con-nosotros' })
  @VacioComoAusente()
  @IsOptional()
  @IsUrl({ require_protocol: true }, { message: 'El enlace de postulación debe ser una URL que empiece con http(s)://' })
  @MaxLength(255)
  url_postulacion?: string;

  @ApiPropertyOptional({ example: 'rrhh@empresa.cl' })
  @VacioComoAusente()
  @IsOptional()
  @IsEmail({}, { message: 'El correo de contacto no es válido' })
  @MaxLength(150)
  correo_contacto?: string;

  @ApiPropertyOptional({ default: false, description: 'Emite notificación a todos los egresados al publicar' })
  @IsOptional()
  @IsBoolean()
  notificar?: boolean;

  @ApiPropertyOptional({ description: 'Mensaje que se mostrará en la notificación (si se omite, se usa la descripción/título)' })
  @IsOptional()
  @Recortar()
  @IsString()
  @MaxLength(2000)
  mensaje_notificacion?: string;
}

export class ActualizarOfertaDto extends PartialType(CrearOfertaDto) {
  @ApiPropertyOptional({ description: 'false = la oferta deja de mostrarse a los egresados' })
  @IsOptional()
  @IsBoolean()
  activa?: boolean;
}

export class FiltroOfertasDto extends PaginacionDto {
  @ApiPropertyOptional({ description: 'Busca en título, empresa y requisitos' })
  @IsOptional()
  @IsString()
  busqueda?: string;

  @ApiPropertyOptional({ enum: TipoOferta })
  @IsOptional()
  @IsEnum(TipoOferta)
  tipo?: TipoOferta;

  @ApiPropertyOptional({ description: 'Solo personal: incluir ofertas cerradas o vencidas' })
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  todas?: boolean;
}
