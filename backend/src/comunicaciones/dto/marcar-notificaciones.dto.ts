import { ApiProperty } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsInt, Min } from 'class-validator';

export class MarcarNotificacionesDto {
  @ApiProperty({ type: [Number], example: [1, 2], description: 'IDs visibles para el usuario autenticado' })
  @IsArray()
  @ArrayMaxSize(50)
  @IsInt({ each: true })
  @Min(1, { each: true })
  ids_notificacion: number[];
}
