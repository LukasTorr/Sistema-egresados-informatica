import { ApiPropertyOptional, PartialType, PickType } from '@nestjs/swagger';
import { EstadoPerfil } from '@prisma/client';
import { IsEnum, IsOptional } from 'class-validator';
import { DatosPersonalesDto } from './crear-egresado.dto';

export class ActualizarEgresadoDto extends PartialType(DatosPersonalesDto) {
  @ApiPropertyOptional({ enum: EstadoPerfil })
  @IsOptional()
  @IsEnum(EstadoPerfil)
  estado_perfil?: EstadoPerfil;
}

export class ActualizarMiPerfilDto extends PartialType(
  PickType(DatosPersonalesDto, [
    'nombres', 'apellido_paterno', 'apellido_materno', 'sexo',
    'pais_residencia', 'region_residencia', 'ciudad_residencia', 'localidad_otra',
  ] as const),
  { skipNullProperties: false },
) {}
