import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CanalComunicacion, EstadoPerfil, Prisma, RolCuenta } from '@prisma/client';
import { UsuarioToken } from '../common/decorators/usuario-actual.decorator';
import { PaginacionDto, rangoPagina, respuestaPaginada } from '../common/utils/paginacion.dto';
import { CorreoService } from '../correo/correo.service';
import { PrismaService } from '../prisma/prisma.service';
import { CrearComunicacionDto } from './dto/crear-comunicacion.dto';

const INCLUDE_COMUNICACION = {
  especialidad: true,
  autor: { select: { id_cuenta: true, correo: true } },
  funcionario: { select: { nombres: true, apellido_paterno: true, cargo: true } },
} satisfies Prisma.comunicacionInclude;

@Injectable()
export class ComunicacionesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly correo: CorreoService,
  ) {}

  get correoHabilitado(): boolean {
    return this.correo.habilitado;
  }

  async publicar(dto: CrearComunicacionDto, autor: UsuarioToken) {
    if (
      dto.id_especialidad !== undefined &&
      !(await this.prisma.especialidad.findUnique({ where: { id_especialidad: dto.id_especialidad } }))
    ) {
      throw new BadRequestException(`La especialidad ${dto.id_especialidad} no existe`);
    }

    const { anio_egreso_desde: desde, anio_egreso_hasta: hasta } = dto;
    if (desde && hasta && desde > hasta) {
      throw new BadRequestException('El año "desde" no puede ser mayor que el año "hasta"');
    }
    const canal = dto.canal ?? CanalComunicacion.PORTAL;
    if (canal !== CanalComunicacion.PORTAL && !this.correo.habilitado) {
      throw new BadRequestException(
        'El envío por correo aún no está configurado (falta la cuenta de correo en el servidor). Publica solo en el portal.',
      );
    }

    const whereEgresados: Prisma.egresadoWhereInput = {
      estado_perfil: { not: EstadoPerfil.INACTIVO },
      id_especialidad: dto.id_especialidad,
      anio_egreso: desde || hasta ? { gte: desde, lte: hasta } : undefined,
    };
    const total_destinatarios = await this.prisma.egresado.count({ where: whereEgresados });

    let correos_enviados = 0;
    if (canal !== CanalComunicacion.PORTAL) {
      const correos = await this.prisma.egresado_correo.findMany({
        where: { es_principal: true, egresado: whereEgresados },
        select: { correo: true },
      });
      correos_enviados = await this.correo.enviarMasivo(
        correos.map((c) => c.correo),
        dto.titulo,
        `${dto.contenido}\n\n—\nDepartamento de Ingeniería en Computación e Informática, Universidad de Tarapacá`,
      );
    }

    return this.prisma.comunicacion.create({
      data: {
        ...dto,
        canal,
        id_cuenta_autor: autor.sub,
        id_funcionario: autor.id_funcionario,
        total_destinatarios,
        correos_enviados,
      },
      include: INCLUDE_COMUNICACION,
    });
  }

  async listar(paginacion: PaginacionDto) {
    const [total, datos] = await this.prisma.$transaction([
      this.prisma.comunicacion.count(),
      this.prisma.comunicacion.findMany({
        include: INCLUDE_COMUNICACION,
        orderBy: { fecha_publicacion: 'desc' },
        ...rangoPagina(paginacion),
      }),
    ]);
    return respuestaPaginada(paginacion, total, datos);
  }

  async misComunicaciones(usuario: UsuarioToken, paginacion: PaginacionDto) {
    const where = await this.filtroDestinatario(usuario);
    const [total, datos] = await this.prisma.$transaction([
      this.prisma.comunicacion.count({ where }),
      this.prisma.comunicacion.findMany({
        where,
        include: INCLUDE_COMUNICACION,
        orderBy: { fecha_publicacion: 'desc' },
        ...rangoPagina(paginacion),
      }),
    ]);
    return respuestaPaginada(paginacion, total, datos);
  }

  async obtener(id_comunicacion: number, usuario: UsuarioToken) {
    const where: Prisma.comunicacionWhereInput = { id_comunicacion };
    if (usuario.rol === RolCuenta.EGRESADO) {
      where.AND = [await this.filtroDestinatario(usuario)];
    }
    const comunicacion = await this.prisma.comunicacion.findFirst({
      where,
      include: INCLUDE_COMUNICACION,
    });
    if (!comunicacion) throw new NotFoundException('Comunicación no encontrada');
    return comunicacion;
  }

  private async filtroDestinatario(usuario: UsuarioToken): Promise<Prisma.comunicacionWhereInput> {
    if (!usuario.id_egresado) {
      throw new ForbiddenException('Tu cuenta no está asociada a un egresado');
    }
    const egresado = await this.prisma.egresado.findUniqueOrThrow({
      where: { id_egresado: usuario.id_egresado },
    });
    return {
      AND: [
        { OR: [{ id_especialidad: null }, { id_especialidad: egresado.id_especialidad ?? -1 }] },
        { OR: [{ anio_egreso_desde: null }, { anio_egreso_desde: { lte: egresado.anio_egreso ?? -1 } }] },
        { OR: [{ anio_egreso_hasta: null }, { anio_egreso_hasta: { gte: egresado.anio_egreso ?? 9999 } }] },
      ],
    };
  }
}
