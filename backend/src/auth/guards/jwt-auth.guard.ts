import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';
import { PERMITE_CONTRASENA_TEMPORAL } from '../../common/decorators/contrasena-temporal.decorator';
import { IS_PUBLIC_KEY } from '../../common/decorators/public.decorator';
import { UsuarioToken } from '../../common/decorators/usuario-actual.decorator';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const esPublica = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (esPublica) return true;

    const request = context.switchToHttp().getRequest<Request>();
    const [tipo, token] = request.headers.authorization?.split(' ') ?? [];
    if (tipo !== 'Bearer' || !token) {
      throw new UnauthorizedException('Falta el token de acceso');
    }
    let usuario: UsuarioToken;
    try {
      usuario = await this.jwt.verifyAsync<UsuarioToken>(token);
    } catch {
      throw new UnauthorizedException('Token inválido o expirado');
    }
    request['user'] = usuario;

    // Con contraseña temporal solo se puede ver el perfil y cambiarla.
    if (
      usuario.temporal &&
      !this.reflector.getAllAndOverride<boolean>(PERMITE_CONTRASENA_TEMPORAL, [
        context.getHandler(),
        context.getClass(),
      ])
    ) {
      throw new ForbiddenException('Debes cambiar tu contraseña temporal antes de continuar');
    }
    return true;
  }
}
