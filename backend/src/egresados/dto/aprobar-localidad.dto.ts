import { IsNotEmpty, IsString, Length, MaxLength, ValidateIf } from 'class-validator';

export class AprobarLocalidadDto {
  @IsString()
  @Length(2, 2)
  pais_residencia: string;

  @ValidateIf((_objeto, valor: unknown) => valor !== null)
  @IsString()
  @MaxLength(20)
  region_residencia: string | null;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  ciudad_residencia: string;
}
