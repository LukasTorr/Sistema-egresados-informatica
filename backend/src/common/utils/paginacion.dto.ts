import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

export class PaginacionDto {
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  pagina: number = 1;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  por_pagina: number = 20;
}

/** skip/take de Prisma para la página pedida. */
export function rangoPagina({ pagina, por_pagina }: PaginacionDto) {
  return { skip: (pagina - 1) * por_pagina, take: por_pagina };
}

/** Forma común de todas las respuestas paginadas de la API. */
export function respuestaPaginada<T>({ pagina, por_pagina }: PaginacionDto, total: number, datos: T[]) {
  return { total, pagina, por_pagina, total_paginas: Math.ceil(total / por_pagina), datos };
}
