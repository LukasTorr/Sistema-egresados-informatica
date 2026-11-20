import { ArgumentsHost, Catch, HttpStatus, Logger } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { Prisma } from '@prisma/client';
import type { Response } from 'express';

/**
 * Convierte los errores conocidos de Prisma en respuestas HTTP claras y en español,
 * en vez de un 500 genérico. Cubre sobre todo los casos de carrera: dos peticiones
 * simultáneas que crean el mismo registro o uno que se borró entremedio.
 */
@Catch(Prisma.PrismaClientKnownRequestError)
export class PrismaExcepcionFilter extends BaseExceptionFilter {
  private readonly logger = new Logger(PrismaExcepcionFilter.name);

  catch(error: Prisma.PrismaClientKnownRequestError, host: ArgumentsHost) {
    const respuesta = RESPUESTAS[error.code];
    if (!respuesta) {
      this.logger.error(`Error de base de datos ${error.code}: ${error.message}`);
      return super.catch(error, host);
    }
    const [statusCode, message] = respuesta;
    host
      .switchToHttp()
      .getResponse<Response>()
      .status(statusCode)
      .json({ statusCode, message, error: HttpStatus[statusCode] });
  }
}

const RESPUESTAS: Record<string, [number, string]> = {
  P2002: [HttpStatus.CONFLICT, 'Ya existe un registro con esos datos'],
  P2003: [HttpStatus.BAD_REQUEST, 'El registro hace referencia a datos que no existen o está en uso'],
  P2034: [HttpStatus.CONFLICT, 'Otra operación modificó los mismos datos al mismo tiempo. Intenta de nuevo'],
  P2025: [HttpStatus.NOT_FOUND, 'El registro no existe o ya fue eliminado'],
};
