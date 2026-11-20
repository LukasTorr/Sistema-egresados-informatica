import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, Matches, MinLength } from 'class-validator';
import { Minusculas, Recortar } from '../../common/transformadores';

export class SolicitarRecuperacionDto {
  @ApiProperty({ example: '12.345.678-5', description: 'Correo de la cuenta o, para los egresados, su RUT' })
  @Minusculas()
  @IsString()
  @IsNotEmpty({ message: 'Ingresa tu correo o RUT' })
  usuario: string;
}

export class ConfirmarRecuperacionDto extends SolicitarRecuperacionDto {
  @ApiProperty({ example: '482913', description: 'Código de 6 dígitos que llegó por correo' })
  @Recortar()
  @Matches(/^\d{6}$/, { message: 'El código tiene 6 dígitos' })
  codigo: string;

  @ApiProperty({ minLength: 8 })
  @IsString()
  @MinLength(8, { message: 'La contraseña debe tener al menos 8 caracteres' })
  contrasena_nueva: string;
}
