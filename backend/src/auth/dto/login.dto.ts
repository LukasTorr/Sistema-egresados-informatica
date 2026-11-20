import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MinLength } from 'class-validator';
import { Minusculas } from '../../common/transformadores';

export class LoginDto {
  @ApiProperty({
    example: 'admin@icci.cl',
    description: 'Correo de la cuenta o, para los egresados, su RUT (con o sin puntos)',
  })
  @Minusculas()
  @IsString()
  @IsNotEmpty({ message: 'Ingresa tu correo o RUT' })
  usuario: string;

  @ApiProperty({ example: 'Admin1234' })
  @IsString()
  @MinLength(6)
  contrasena: string;
}
