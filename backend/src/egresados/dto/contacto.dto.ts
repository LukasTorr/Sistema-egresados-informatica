import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { TipoCorreo, TipoTelefono } from '@prisma/client';
import { IsBoolean, IsEmail, IsEnum, IsNotEmpty, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { Recortar, Minusculas } from '../../common/transformadores';

export class CorreoDto {
  @ApiProperty({ example: 'juan.perez@gmail.com' })
  @Minusculas()
  @IsEmail({}, { message: 'correo debe ser un correo válido' })
  @MaxLength(150)
  correo: string;

  @ApiPropertyOptional({ enum: TipoCorreo, default: TipoCorreo.PERSONAL })
  @IsOptional()
  @IsEnum(TipoCorreo)
  tipo?: TipoCorreo;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  es_principal?: boolean;
}

export class TelefonoDto {
  @ApiProperty({ example: '+56912345678' })
  @Recortar()
  @Matches(/^\+?[0-9 ]{8,15}$/, {
    message: 'telefono debe tener entre 8 y 15 dígitos (puede empezar con +)',
  })
  telefono: string;

  @ApiPropertyOptional({ enum: TipoTelefono, default: TipoTelefono.MOVIL })
  @IsOptional()
  @IsEnum(TipoTelefono)
  tipo?: TipoTelefono;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  es_principal?: boolean;
}

export class ActualizarCorreoDto extends PartialType(CorreoDto) {}
export class ActualizarTelefonoDto extends PartialType(TelefonoDto) {}

export class CambiarMiCorreoDto {
  @ApiProperty({ example: 'nuevo@example.com' })
  @Minusculas()
  @IsEmail({}, { message: 'correo debe ser un correo válido' })
  @MaxLength(150)
  correo: string;

  @ApiProperty({ writeOnly: true })
  @IsString()
  @IsNotEmpty()
  contrasena_actual: string;
}
