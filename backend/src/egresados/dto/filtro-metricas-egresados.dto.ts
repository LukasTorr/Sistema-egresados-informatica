import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

export class FiltroMetricasEgresadosDto {
  @ApiPropertyOptional({ description: 'Año de egreso desde (inclusive)', example: 2022 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1900)
  @Max(2200)
  anio_egreso_desde?: number;

  @ApiPropertyOptional({ description: 'Año de egreso hasta (inclusive)', example: 2026 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1900)
  @Max(2200)
  anio_egreso_hasta?: number;
}
