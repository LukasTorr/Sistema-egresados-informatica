import { BadRequestException, ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { RolCuenta } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { randomInt } from 'crypto';
import { UsuarioToken } from '../common/decorators/usuario-actual.decorator';
import { esRutValido, normalizarRut } from '../common/validators/rut.validator';
import { CorreoService } from '../correo/correo.service';
import { PrismaService } from '../prisma/prisma.service';
import { ActivarCuentaDto } from './dto/activar-cuenta.dto';
import { CambiarContrasenaDto } from './dto/cambiar-contrasena.dto';
import { LoginDto } from './dto/login.dto';
import { LoginRespuestaDto } from './dto/login-respuesta.dto';
import { ConfirmarRecuperacionDto, SolicitarRecuperacionDto } from './dto/recuperar-contrasena.dto';

const MINUTOS_VIGENCIA_CODIGO = 15;
const MAX_INTENTOS_CODIGO = 5;
const MAX_CODIGOS_POR_HORA = 5;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly correo: CorreoService,
  ) {}

  static hashContrasena(contrasena: string) {
    return bcrypt.hash(contrasena, 10);
  }

  async login(dto: LoginDto): Promise<LoginRespuestaDto> {
    const cuenta = await this.buscarCuenta(dto.usuario);

    const valida =
      cuenta && (await bcrypt.compare(dto.contrasena, cuenta.contrasena_hash));
    if (!cuenta || !valida) {
      throw new UnauthorizedException('Usuario o contraseña incorrectos');
    }
    if (!cuenta.activo) {
      throw new UnauthorizedException('La cuenta está desactivada');
    }

    const payload: UsuarioToken = {
      sub: cuenta.id_cuenta,
      correo: cuenta.correo,
      rol: cuenta.rol,
      id_egresado: cuenta.egresado?.id_egresado,
      id_funcionario: cuenta.funcionario?.id_funcionario,
      ...(cuenta.debe_cambiar_contrasena ? { temporal: true } : {}),
    };

    return {
      access_token: await this.jwt.signAsync(payload),
      usuario: {
        id_cuenta: cuenta.id_cuenta,
        correo: cuenta.correo,
        rol: cuenta.rol,
        id_egresado: payload.id_egresado,
        id_funcionario: payload.id_funcionario,
        debe_cambiar_contrasena: cuenta.debe_cambiar_contrasena,
      },
    };
  }

  async perfil(usuario: UsuarioToken) {
    return this.prisma.cuenta.findUniqueOrThrow({
      where: { id_cuenta: usuario.sub },
      select: {
        id_cuenta: true,
        correo: true,
        rol: true,
        fecha_verificacion: true,
        debe_cambiar_contrasena: true,
        funcionario: true,
        egresado: {
          select: { id_egresado: true, rut: true, nombres: true, apellido_paterno: true },
        },
      },
    });
  }

  async cambiarContrasena(usuario: UsuarioToken, dto: CambiarContrasenaDto) {
    const cuenta = await this.prisma.cuenta.findUniqueOrThrow({
      where: { id_cuenta: usuario.sub },
    });
    if (!(await bcrypt.compare(dto.contrasena_actual, cuenta.contrasena_hash))) {
      // 400 y no 401: un 401 haría que el frontend cierre la sesión.
      throw new BadRequestException('La contraseña actual no es correcta');
    }
    if (dto.contrasena_nueva === dto.contrasena_actual) {
      throw new BadRequestException('La nueva contraseña debe ser distinta de la actual');
    }
    await this.prisma.cuenta.update({
      where: { id_cuenta: usuario.sub },
      data: {
        contrasena_hash: await AuthService.hashContrasena(dto.contrasena_nueva),
        debe_cambiar_contrasena: false,
      },
    });
    // Token nuevo sin la marca de contraseña temporal, para que pueda seguir usando el sistema sin volver a entrar.
    const payload: UsuarioToken = {
      sub: usuario.sub,
      correo: usuario.correo,
      rol: usuario.rol,
      id_egresado: usuario.id_egresado,
      id_funcionario: usuario.id_funcionario,
    };
    return { mensaje: 'Contraseña actualizada', access_token: await this.jwt.signAsync(payload) };
  }

  // Los egresados registrados con correo ya reciben su cuenta con una contraseña temporal por correo.
  // Esto queda para los que se registraron sin correo: activan su cuenta con el RUT y eligen su contraseña.
  async activarCuenta(dto: ActivarCuentaDto) {
    const egresado = await this.prisma.egresado.findUnique({
      where: { rut: dto.rut },
      include: { correos: { orderBy: [{ es_principal: 'desc' }, { id_correo: 'asc' }] } },
    });
    if (!egresado) {
      throw new BadRequestException(
        'No encontramos un egresado con ese RUT. Revisa el RUT o contacta a la Secretaría.',
      );
    }
    if (egresado.id_cuenta) {
      throw new ConflictException(
        'Ya tienes una cuenta. Inicia sesión con tu RUT y la contraseña temporal que te llegó por correo; ' +
          'si no la encuentras, pide a la Secretaría que te envíe una nueva.',
      );
    }
    const correo = dto.correo ?? egresado.correos[0]?.correo;
    if (!correo) {
      throw new BadRequestException('No tienes un correo registrado. Ingresa uno para crear tu cuenta.');
    }
    if (await this.prisma.cuenta.findUnique({ where: { correo } })) {
      throw new ConflictException('Ese correo ya está en uso por otra cuenta. Ingresa otro.');
    }
    const correoNuevo = !egresado.correos.some((c) => c.correo.toLowerCase() === correo.toLowerCase());

    await this.prisma.$transaction(async (tx) => {
      const cuenta = await tx.cuenta.create({
        data: {
          correo,
          contrasena_hash: await AuthService.hashContrasena(dto.contrasena),
          rol: RolCuenta.EGRESADO,
          fecha_verificacion: new Date(),
        },
      });
      await tx.egresado.update({
        where: { id_egresado: egresado.id_egresado },
        data: { id_cuenta: cuenta.id_cuenta },
      });
      if (correoNuevo) {
        await tx.egresado_correo.create({
          data: { id_egresado: egresado.id_egresado, correo, es_principal: egresado.correos.length === 0 },
        });
      }
    });
    return { mensaje: 'Cuenta activada. Ya puedes iniciar sesión con tu RUT o tu correo.', correo };
  }

  // ---- ¿Olvidaste tu contraseña? ----
  // Paso 1: se envía un código de 6 dígitos al correo de la cuenta. La respuesta es siempre la misma,
  // exista o no la cuenta, para no revelar qué correos o RUT están registrados.
  async solicitarRecuperacion(dto: SolicitarRecuperacionDto) {
    const respuesta = {
      mensaje:
        'Si los datos corresponden a una cuenta registrada, enviamos un código de verificación a su correo. ' +
        `El código vence en ${MINUTOS_VIGENCIA_CODIGO} minutos.`,
    };
    const cuenta = await this.buscarCuenta(dto.usuario);
    if (!cuenta || !cuenta.activo) return respuesta;

    // Límite anti-abuso: un código por minuto y como máximo 5 por hora.
    const haceUnaHora = new Date(Date.now() - 60 * 60 * 1000);
    const recientes = await this.prisma.codigo_recuperacion.findMany({
      where: { id_cuenta: cuenta.id_cuenta, fecha_creacion: { gte: haceUnaHora } },
      orderBy: { fecha_creacion: 'desc' },
      select: { fecha_creacion: true },
    });
    if (
      recientes.length >= MAX_CODIGOS_POR_HORA ||
      (recientes[0] && Date.now() - recientes[0].fecha_creacion.getTime() < 60 * 1000)
    ) {
      return respuesta;
    }

    const codigo = String(randomInt(0, 1_000_000)).padStart(6, '0');
    await this.prisma.$transaction([
      // Solo vale el último código pedido.
      this.prisma.codigo_recuperacion.updateMany({
        where: { id_cuenta: cuenta.id_cuenta, fecha_uso: null },
        data: { fecha_uso: new Date() },
      }),
      this.prisma.codigo_recuperacion.create({
        data: {
          id_cuenta: cuenta.id_cuenta,
          codigo_hash: await bcrypt.hash(codigo, 10),
          expira: new Date(Date.now() + MINUTOS_VIGENCIA_CODIGO * 60 * 1000),
        },
      }),
    ]);
    await this.correo.enviarCodigoRecuperacion(cuenta.correo, codigo, MINUTOS_VIGENCIA_CODIGO);
    return respuesta;
  }

  // Paso 2: con el código correcto se cambia la contraseña.
  async confirmarRecuperacion(dto: ConfirmarRecuperacionDto) {
    const invalido = new BadRequestException('El código no es válido o ya venció. Solicita uno nuevo.');
    const cuenta = await this.buscarCuenta(dto.usuario);
    if (!cuenta || !cuenta.activo) throw invalido;

    const registro = await this.prisma.codigo_recuperacion.findFirst({
      where: { id_cuenta: cuenta.id_cuenta, fecha_uso: null },
      orderBy: { fecha_creacion: 'desc' },
    });
    if (!registro || registro.expira < new Date() || registro.intentos >= MAX_INTENTOS_CODIGO) throw invalido;

    if (!(await bcrypt.compare(dto.codigo, registro.codigo_hash))) {
      const intentos = registro.intentos + 1;
      const quedan = MAX_INTENTOS_CODIGO - intentos;
      await this.prisma.codigo_recuperacion.update({
        where: { id_codigo: registro.id_codigo },
        data: { intentos, ...(quedan <= 0 ? { fecha_uso: new Date() } : {}) },
      });
      throw new BadRequestException(
        quedan > 0
          ? `El código no es correcto. Te quedan ${quedan} ${quedan === 1 ? 'intento' : 'intentos'}.`
          : 'Superaste los intentos permitidos. Solicita un código nuevo.',
      );
    }

    await this.prisma.$transaction([
      this.prisma.cuenta.update({
        where: { id_cuenta: cuenta.id_cuenta },
        data: {
          contrasena_hash: await AuthService.hashContrasena(dto.contrasena_nueva),
          debe_cambiar_contrasena: false,
        },
      }),
      this.prisma.codigo_recuperacion.updateMany({
        where: { id_cuenta: cuenta.id_cuenta, fecha_uso: null },
        data: { fecha_uso: new Date() },
      }),
    ]);
    return { mensaje: 'Contraseña restablecida. Ya puedes iniciar sesión con tu nueva contraseña.' };
  }

  /** Busca la cuenta por correo o, si es un RUT válido, por el RUT del egresado. */
  private async buscarCuenta(usuario: string) {
    const include = {
      egresado: { select: { id_egresado: true } },
      funcionario: { select: { id_funcionario: true } },
    } as const;
    const valor = usuario.trim();
    if (!valor.includes('@') && esRutValido(valor)) {
      const egresado = await this.prisma.egresado.findUnique({
        where: { rut: normalizarRut(valor) },
        select: { cuenta: { include } },
      });
      return egresado?.cuenta ?? null;
    }
    return this.prisma.cuenta.findUnique({ where: { correo: valor }, include });
  }
}
