import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { RolCuenta } from '@prisma/client';

export interface UsuarioToken {
  sub: number; // id_cuenta
  correo: string;
  rol: RolCuenta;
  id_egresado?: number;
  id_funcionario?: number;
  /** true mientras la cuenta tenga una contraseña temporal que debe cambiar. */
  temporal?: boolean;
}

export const UsuarioActual = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): UsuarioToken =>
    ctx.switchToHttp().getRequest().user,
);
