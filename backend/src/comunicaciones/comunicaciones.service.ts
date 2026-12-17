import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CanalComunicacion, EstadoPerfil, Prisma, RolCuenta, TipoDestinoNotificacion } from '@prisma/client';
import { UsuarioToken } from '../common/decorators/usuario-actual.decorator';
import { PaginacionDto, rangoPagina, respuestaPaginada } from '../common/utils/paginacion.dto';
import { CorreoService } from '../correo/correo.service';
import { PrismaService } from '../prisma/prisma.service';
import { CrearComunicacionDto } from './dto/crear-comunicacion.dto';

const INCLUDE_COMUNICACION = {
  carrera: true,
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

  async publicar(
    dto: CrearComunicacionDto,
    autor: UsuarioToken,
    audienciaExtra?: Prisma.egresadoWhereInput,
  ) {
    if (
      dto.id_carrera !== undefined &&
      !(await this.prisma.carrera.findUnique({ where: { id_carrera: dto.id_carrera } }))
    ) {
      throw new BadRequestException(`La carrera ${dto.id_carrera} no existe`);
    }

    const { anio_titulacion_desde: desde, anio_titulacion_hasta: hasta } = dto;
    if (desde && hasta && desde > hasta) {
      throw new BadRequestException('El año "desde" no puede ser mayor que el año "hasta"');
    }
    const canal = dto.canal ?? CanalComunicacion.PORTAL;
    if (canal !== CanalComunicacion.PORTAL && !this.correo.habilitado) {
      throw new BadRequestException(
        'El envío por correo aún no está configurado (falta la cuenta de correo en el servidor). Publica solo en el portal.',
      );
    }

    const tipo_destino = dto.tipo_destino ?? TipoDestinoNotificacion.GENERAL;
    await this.validarDestino(tipo_destino, dto.id_destino);
    const filtros: Prisma.egresadoWhereInput = {
      estado_perfil: { not: EstadoPerfil.INACTIVO },
      id_carrera: dto.id_carrera,
      anio_titulacion: desde || hasta ? { gte: desde, lte: hasta } : undefined,
    };
    const whereEgresados: Prisma.egresadoWhereInput = audienciaExtra
      ? { AND: [filtros, audienciaExtra] }
      : filtros;
    const destinatarios = await this.prisma.egresado.findMany({
      where: whereEgresados,
      select: { id_egresado: true },
    });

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

    const { tipo_destino: _tipoDestino, id_destino: _idDestino, ...datos } = dto;
    return this.prisma.$transaction(async (tx) => {
      const comunicacion = await tx.comunicacion.create({
        data: {
          ...datos,
          canal,
          tipo_destino,
          id_destino: dto.id_destino,
          id_cuenta_autor: autor.sub,
          id_funcionario: autor.id_funcionario,
          total_destinatarios: destinatarios.length,
          correos_enviados,
        },
      });
      if (destinatarios.length) {
        await tx.notificacion.createMany({
          data: destinatarios.map(({ id_egresado }) => ({
            id_comunicacion: comunicacion.id_comunicacion,
            id_egresado,
          })),
        });
      }
      return tx.comunicacion.findUniqueOrThrow({
        where: { id_comunicacion: comunicacion.id_comunicacion },
        include: INCLUDE_COMUNICACION,
      });
    });
  }

  async publicarNotificacionRecurso(
    datos: {
      titulo: string;
      contenido: string;
      tipo_destino: TipoDestinoNotificacion;
      id_destino: number;
      id_actividad_asistentes?: number;
    },
    autor: UsuarioToken,
  ) {
    const audiencia: Prisma.egresadoWhereInput | undefined = datos.id_actividad_asistentes
      ? {
          asistencias: {
            some: {
              asistio: true,
              sesion: { is: { id_actividad: datos.id_actividad_asistentes } },
            },
          },
        }
      : undefined;
    return this.publicar(
      {
        titulo: datos.titulo,
        contenido: datos.contenido,
        canal: CanalComunicacion.PORTAL,
        tipo_destino: datos.tipo_destino,
        id_destino: datos.id_destino,
      },
      autor,
      audiencia,
    );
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
    const where: Prisma.comunicacionWhereInput = {
      OR: [
        await this.filtroDestinatario(usuario),
        { notificaciones: { some: { id_egresado: usuario.id_egresado ?? -1 } } },
      ],
    };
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

  async misNotificaciones(usuario: UsuarioToken, paginacion: PaginacionDto) {
    if (!usuario.id_egresado) throw new ForbiddenException('Tu cuenta no está asociada a un egresado');
    const where = { id_egresado: usuario.id_egresado };
    const [total, datos] = await this.prisma.$transaction([
      this.prisma.notificacion.count({ where }),
      this.prisma.notificacion.findMany({
        where,
        include: { comunicacion: { include: INCLUDE_COMUNICACION } },
        orderBy: { fecha_entrega: 'desc' },
        ...rangoPagina(paginacion),
      }),
    ]);
    return respuestaPaginada(paginacion, total, datos);
  }

  async marcarNotificacionesLeidas(usuario: UsuarioToken, ids_notificacion?: number[]) {
    if (!usuario.id_egresado) throw new ForbiddenException('Tu cuenta no está asociada a un egresado');
    const resultado = await this.prisma.notificacion.updateMany({
      where: {
        id_egresado: usuario.id_egresado,
        leida: false,
        id_notificacion: ids_notificacion ? { in: ids_notificacion } : undefined,
      },
      data: { leida: true, fecha_lectura: new Date() },
    });
    return { actualizadas: resultado.count };
  }

  async marcarNotificacionLeida(id_notificacion: number, usuario: UsuarioToken) {
    if (!usuario.id_egresado) throw new ForbiddenException('Tu cuenta no está asociada a un egresado');
    const resultado = await this.prisma.notificacion.updateMany({
      where: { id_notificacion, id_egresado: usuario.id_egresado, leida: false },
      data: { leida: true, fecha_lectura: new Date() },
    });
    if (!resultado.count) {
      const existe = await this.prisma.notificacion.findFirst({
        where: { id_notificacion, id_egresado: usuario.id_egresado },
        select: { id_notificacion: true },
      });
      if (!existe) throw new NotFoundException('Notificación no encontrada');
    }
    return { mensaje: 'Notificación marcada como leída' };
  }

  async obtener(id_comunicacion: number, usuario: UsuarioToken) {
    const where: Prisma.comunicacionWhereInput = { id_comunicacion };
    if (usuario.rol === RolCuenta.EGRESADO) {
      where.AND = [{
        OR: [
          await this.filtroDestinatario(usuario),
          { notificaciones: { some: { id_egresado: usuario.id_egresado ?? -1 } } },
        ],
      }];
    }
    const comunicacion = await this.prisma.comunicacion.findFirst({
      where,
      include: INCLUDE_COMUNICACION,
    });
    if (!comunicacion) throw new NotFoundException('Comunicación no encontrada');
    if (usuario.id_egresado) {
      await this.prisma.notificacion.updateMany({
        where: { id_comunicacion, id_egresado: usuario.id_egresado, leida: false },
        data: { leida: true, fecha_lectura: new Date() },
      });
    }
    return comunicacion;
  }

  private async validarDestino(tipo: TipoDestinoNotificacion, id?: number) {
    if (tipo === TipoDestinoNotificacion.GENERAL) {
      if (id !== undefined) throw new BadRequestException('El destino GENERAL no acepta id_destino');
      return;
    }
    if (!id) throw new BadRequestException(`id_destino es obligatorio para el destino ${tipo}`);
    const existe =
      tipo === TipoDestinoNotificacion.ACTIVIDAD
        ? await this.prisma.actividad.findUnique({ where: { id_actividad: id }, select: { id_actividad: true } })
        : tipo === TipoDestinoNotificacion.SESION
          ? await this.prisma.sesion_actividad.findUnique({ where: { id_sesion: id }, select: { id_sesion: true } })
          : tipo === TipoDestinoNotificacion.OFERTA
            ? await this.prisma.oferta_laboral.findUnique({ where: { id_oferta: id }, select: { id_oferta: true } })
            : await this.prisma.encuesta.findUnique({ where: { id_encuesta: id }, select: { id_encuesta: true } });
    if (!existe) throw new BadRequestException(`El destino ${tipo} con id ${id} no existe`);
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
        { OR: [{ id_carrera: null }, { id_carrera: egresado.id_carrera ?? -1 }] },
        { OR: [{ anio_egreso_desde: null }, { anio_egreso_desde: { lte: egresado.anio_egreso ?? -1 } }] },
        { OR: [{ anio_egreso_hasta: null }, { anio_egreso_hasta: { gte: egresado.anio_egreso ?? 9999 } }] },
        { OR: [{ anio_titulacion_desde: null }, { anio_titulacion_desde: { lte: egresado.anio_titulacion ?? -1 } }] },
        { OR: [{ anio_titulacion_hasta: null }, { anio_titulacion_hasta: { gte: egresado.anio_titulacion ?? 9999 } }] },
      ],
    };
  }
}
