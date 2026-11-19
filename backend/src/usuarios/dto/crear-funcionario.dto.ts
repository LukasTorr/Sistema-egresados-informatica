import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CargoFuncionario } from '@prisma/client';
import { IsEmail, IsIn, IsNotEmpty, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { Minusculas } from '../../common/transformadores';

// El cliente definió dos actores del personal: Jefatura de Carrera y Secretaría.
export const CARGOS_PERMITIDOS = [CargoFuncionario.JEFE_CARRERA, CargoFuncionario.SECRETARIA] as const;

export class CrearFuncionarioDto {
  @ApiProperty({ example: 'secretaria@icci.cl' })
  @Minusculas()
  @IsEmail()
  correo: string;

  @ApiProperty({ minLength: 8, example: 'Secreta2026' })
  @IsString()
  @MinLength(8)
  contrasena: string;

  @ApiProperty({ example: 'María José' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  nombres: string;

  @ApiProperty({ example: 'Pérez' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  apellido_paterno: string;

  @ApiPropertyOptional({ example: 'Soto' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  apellido_materno?: string;

  @ApiProperty({
    enum: CARGOS_PERMITIDOS,
    description:
      'JEFE_CARRERA tiene todos los permisos (incluida la gestión de cuentas); SECRETARIA gestiona egresados, ' +
      'comunicaciones, actividades y encuestas.',
  })
  @IsIn(CARGOS_PERMITIDOS, { message: 'cargo debe ser JEFE_CARRERA o SECRETARIA' })
  cargo: (typeof CARGOS_PERMITIDOS)[number];
}
