import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

export class FiltroMetricasEgresadosDto {
  @ApiPropertyOptional({ description: 'Año de titulación desde (inclusive)', example: 2022 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1900)
  @Max(2200)
  anio_titulacion_desde?: number;

  @ApiPropertyOptional({ description: 'Año de titulación hasta (inclusive)', example: 2026 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1900)
  @Max(2200)
  anio_titulacion_hasta?: number;
}
