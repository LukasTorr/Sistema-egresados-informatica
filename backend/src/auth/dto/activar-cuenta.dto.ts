import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsString, MinLength } from 'class-validator';
import { IsRut } from '../../common/validators/rut.validator';
import { Minusculas, RutNormalizado } from '../../common/transformadores';

export class ActivarCuentaDto {
  @ApiProperty({ example: '12.345.678-5', description: 'RUT con el que la Secretaría registró al egresado' })
  @RutNormalizado()
  @IsRut()
  rut: string;

  @ApiPropertyOptional({
    example: 'camila.rojas@gmail.com',
    description:
      'Correo para la cuenta y las comunicaciones. Si no se envía se usa el correo principal registrado; ' +
      'si se envía uno nuevo, se agrega a sus contactos.',
  })
  @IsOptional()
  @Minusculas({ vacioComoAusente: true })
  @IsEmail({}, { message: 'correo debe ser un correo válido' })
  correo?: string;

  @ApiProperty({ minLength: 8 })
  @IsString()
  @MinLength(8, { message: 'La contraseña debe tener al menos 8 caracteres' })
  contrasena: string;
}
