import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, RolCuenta, TipoArchivoInforme, TipoDestinoNotificacion } from '@prisma/client';
import { randomInt, randomUUID } from 'crypto';
import { mkdir, readFile, unlink, writeFile } from 'fs/promises';
import { extname, join, resolve } from 'path';
import { UsuarioToken } from '../common/decorators/usuario-actual.decorator';
import { ComunicacionesService } from '../comunicaciones/comunicaciones.service';
import {
  DURACION_POR_DEFECTO_ACTIVIDAD_MS,
  fechaTerminoActividad,
} from '../common/utils/actividad';
import { EncuestasService } from '../encuestas/encuestas.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  ActualizarActividadDto,
  CrearActividadDto,
  InformeCierreDto,
  RegistrarAsistenciaDto,
  SesionActividadDto,
  SubirArchivoInformeDto,
} from './dto/actividad.dto';
import { generarPdfInforme } from './informe-pdf';

// Tipo de contenido con que se guarda cada extensión permitida.
const MIME_POR_EXTENSION: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.csv': 'text/csv; charset=utf-8',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.xls': 'application/vnd.ms-excel',
};

interface DatosSesion {
  id_sesion?: number;
  titulo: string;
  fecha_inicio: Date;
  fecha_termino: Date | null;
  lugar: string | null;
}

// Se valida por extensión: el navegador informa el tipo de un CSV de formas distintas
// (text/csv, application/vnd.ms-excel o vacío, según el sistema y Excel instalado).
const EXTENSIONES_PERMITIDAS: Record<TipoArchivoInforme, string[]> = {
  INFORME: ['.pdf'],
  EVIDENCIA: ['.pdf', '.jpg', '.jpeg', '.png', '.webp', '.csv', '.xlsx', '.xls'],
};

// Sin 0/O ni 1/I para que el código se lea sin confusiones al proyectarlo.
const ALFABETO_CODIGO = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
// El código sirve desde una hora antes del inicio hasta el término
// (o 4 horas después del inicio si la actividad no tiene término).
const MARGEN_ANTES_MS = 60 * 60 * 1000;

// Descripción con que se marca el PDF que genera el sistema al cerrar el informe.
const DESCRIPCION_PDF_CIERRE = 'Generado por el sistema al cerrar el informe';

const MENSAJE_CERRADO = 'El informe de cierre está cerrado. Para modificarlo, la Jefatura de Carrera debe reabrirlo';

const SELECT_EGRESADO = {
  id_egresado: true,
  rut: true,
  nombres: true,
  apellido_paterno: true,
  apellido_materno: true,
  anio_egreso: true,
} as const;

@Injectable()
export class ActividadesService {
  private readonly carpeta: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly comunicaciones: ComunicacionesService,
    private readonly encuestas: EncuestasService,
    config: ConfigService,
  ) {
    this.carpeta = resolve(config.get<string>('CARPETA_ARCHIVOS', 'uploads'), 'informes');
  }

  // ---------- Actividades ----------

  async crear(dto: CrearActividadDto, autor: UsuarioToken) {
    const sesiones = this.normalizarSesiones(dto);
    if (sesiones.some((sesion) => sesion.id_sesion !== undefined)) {
      throw new BadRequestException('No se puede asignar un id_sesion al crear una actividad');
    }
    const fechas = this.fechasResumen(sesiones);
    const codigosReservados = new Set<string>();
    const creada = await this.prisma.actividad.create({
      data: {
        nombre: dto.nombre,
        objetivo: dto.objetivo,
        descripcion: dto.descripcion,
        tipo: dto.tipo,
        lugar: fechas.lugar,
        fecha_inicio: fechas.fecha_inicio,
        fecha_termino: fechas.fecha_termino,
        cupo: dto.cupo,
        id_cuenta_autor: autor.sub,
        sesiones: {
          create: await Promise.all(
            sesiones.map(async (sesion) => {
              const { id_sesion: _id_sesion, ...datosSesion } = sesion;
              return {
                ...datosSesion,
                codigo_asistencia: await this.codigoNuevo(codigosReservados),
              };
            }),
          ),
        },
      },
      include: { sesiones: { orderBy: { fecha_inicio: 'asc' } } },
    });
    if (dto.notificar) {
      await this.comunicaciones.publicarNotificacionRecurso(
        {
          titulo: creada.nombre,
          contenido: dto.mensaje_notificacion || creada.descripcion || creada.objetivo,
          tipo_destino: TipoDestinoNotificacion.ACTIVIDAD,
          id_destino: creada.id_actividad,
        },
        autor,
      );
    }
    return { ...creada, codigo_asistencia: creada.sesiones[0]?.codigo_asistencia ?? null };
  }

  async listar(usuario: UsuarioToken, soloProximas = false) {
    const esEgresado = usuario.rol === RolCuenta.EGRESADO;
    const where: Prisma.actividadWhereInput = soloProximas
      ? { OR: [{ fecha_inicio: { gte: new Date() } }, { fecha_termino: { gte: new Date() } }] }
      : {};
    const actividades = await this.prisma.actividad.findMany({
      where,
      orderBy: { fecha_inicio: soloProximas ? 'asc' : 'desc' },
      include: {
        _count: { select: { inscripciones: true, encuestas: true } },
        inscripciones: esEgresado
          ? { where: { id_egresado: usuario.id_egresado ?? -1 }, select: { id_inscripcion: true } }
          : false,
        sesiones: {
          orderBy: { fecha_inicio: 'asc' },
          select: {
            id_sesion: true,
            titulo: true,
            fecha_inicio: true,
            fecha_termino: true,
            lugar: true,
            codigo_asistencia: !esEgresado,
            asistencias: esEgresado
              ? {
                  where: { id_egresado: usuario.id_egresado ?? -1 },
                  select: { id_egresado: true, asistio: true },
                }
              : { where: { asistio: true }, select: { id_egresado: true, asistio: true } },
          },
        },
        informe_cierre: { select: { id_informe: true } },
        encuestas: {
          where: esEgresado ? { activa: true } : {},
          select: { id_encuesta: true, titulo: true, modalidad: true, url_forms: true, activa: true },
        },
      },
    });
    return actividades.map(({ inscripciones, sesiones, _count, informe_cierre, encuestas, ...a }) => {
      const cupos_disponibles = a.cupo == null ? null : Math.max(a.cupo - _count.inscripciones, 0);
      if (esEgresado) {
        const sesionesConEstado = sesiones.map(({ asistencias, codigo_asistencia, ...sesion }) => ({
          ...sesion,
          asistio: asistencias.some((asistencia) => asistencia.asistio),
        }));
        const asistio = sesionesConEstado.some((sesion) => sesion.asistio);
        return {
          ...a,
          sesiones: sesionesConEstado,
          total_inscritos: _count.inscripciones,
          cupos_disponibles,
          inscrito: inscripciones.length > 0,
          asistio,
          en_curso: sesionesConEstado.some((sesion) => this.enVentanaDeAsistencia(sesion)),
          encuestas: asistio ? encuestas : [],
        };
      }
      const totalAsistentes = new Set(
        sesiones.flatMap((sesion) => sesion.asistencias.map((asistencia) => asistencia.id_egresado)),
      ).size;
      return {
        ...a,
        codigo_asistencia: sesiones[0]?.codigo_asistencia ?? null,
        encuestas,
        sesiones: sesiones.map(({ asistencias, ...sesion }) => ({
          ...sesion,
          total_asistentes: asistencias.length,
        })),
        total_inscritos: _count.inscripciones,
        cupos_disponibles,
        total_asistentes: totalAsistentes,
        tiene_informe: !!informe_cierre,
      };
    });
  }

  async obtener(id_actividad: number, usuario?: UsuarioToken) {
    if (usuario?.rol === RolCuenta.EGRESADO) {
      if (!usuario.id_egresado) throw new BadRequestException('Tu cuenta no está asociada a un egresado');
      const actividad = await this.prisma.actividad.findUnique({
        where: { id_actividad },
        select: {
          id_actividad: true,
          nombre: true,
          objetivo: true,
          descripcion: true,
          tipo: true,
          lugar: true,
          fecha_inicio: true,
          fecha_termino: true,
          cupo: true,
          sesiones: {
            orderBy: { fecha_inicio: 'asc' },
            select: {
              id_sesion: true,
              titulo: true,
              fecha_inicio: true,
              fecha_termino: true,
              lugar: true,
              asistencias: {
                where: { id_egresado: usuario.id_egresado },
                select: { asistio: true },
              },
            },
          },
          inscripciones: {
            where: { id_egresado: usuario.id_egresado },
            select: { id_inscripcion: true },
          },
        },
      });
      if (!actividad) throw new NotFoundException('Actividad no encontrada');
      const { sesiones, inscripciones, ...datosActividad } = actividad;
      return {
        ...datosActividad,
        inscrito: inscripciones.length > 0,
        sesiones: sesiones.map(({ asistencias, ...sesion }) => ({
          ...sesion,
          asistio: asistencias.some((asistencia) => asistencia.asistio),
        })),
      };
    }
    const actividad = await this.prisma.actividad.findUnique({
      where: { id_actividad },
      include: {
        autor: { select: { correo: true, funcionario: { select: { nombres: true, apellido_paterno: true } } } },
        inscripciones: {
          include: { egresado: { select: SELECT_EGRESADO } },
          orderBy: { egresado: { apellido_paterno: 'asc' } },
        },
        sesiones: {
          orderBy: { fecha_inicio: 'asc' },
          include: {
            asistencias: {
              include: { egresado: { select: SELECT_EGRESADO } },
              orderBy: { egresado: { apellido_paterno: 'asc' } },
            },
          },
        },
        encuestas: { select: { id_encuesta: true, titulo: true, modalidad: true, url_forms: true, activa: true } },
        informe_cierre: { include: { archivos: { orderBy: { fecha_subida: 'asc' } } } },
      },
    });
    if (!actividad) throw new NotFoundException('Actividad no encontrada');
    return {
      ...actividad,
      codigo_asistencia: actividad.sesiones[0]?.codigo_asistencia ?? null,
    };
  }

  async obtenerSesionEgresado(id_sesion: number, usuario: UsuarioToken) {
    if (!usuario.id_egresado) throw new BadRequestException('Tu cuenta no está asociada a un egresado');
    const sesion = await this.prisma.sesion_actividad.findUnique({
      where: { id_sesion },
      include: {
        actividad: {
          select: { id_actividad: true, nombre: true, objetivo: true, descripcion: true },
        },
        asistencias: {
          where: { id_egresado: usuario.id_egresado },
          select: { asistio: true },
        },
      },
    });
    if (!sesion) throw new NotFoundException('Sesión no encontrada');
    const { asistencias, codigo_asistencia: _codigo, ...datosSesion } = sesion;
    return { ...datosSesion, asistio: asistencias.some((asistencia) => asistencia.asistio) };
  }

  async actualizar(id_actividad: number, dto: ActualizarActividadDto) {
    await this.existeOFalla(id_actividad);
    if (dto.cupo !== undefined) {
      const inscritos = await this.prisma.inscripcion_actividad.count({ where: { id_actividad } });
      if (dto.cupo < inscritos) {
        throw new BadRequestException(`El cupo no puede ser menor que las ${inscritos} inscripciones existentes`);
      }
    }
    let sesiones: DatosSesion[] | undefined;
    if (dto.sesiones) {
      sesiones = this.normalizarSesiones(dto);
    } else if (dto.fecha_inicio || dto.fecha_termino || dto.lugar !== undefined) {
      const actuales = await this.prisma.sesion_actividad.findMany({
        where: { id_actividad },
        orderBy: { fecha_inicio: 'asc' },
      });
      sesiones = actuales.map((sesion, indice) => ({
        id_sesion: sesion.id_sesion,
        titulo: sesion.titulo,
        fecha_inicio: indice === 0 && dto.fecha_inicio ? new Date(dto.fecha_inicio) : sesion.fecha_inicio,
        fecha_termino:
          indice === 0 && dto.fecha_termino !== undefined
            ? new Date(dto.fecha_termino)
            : sesion.fecha_termino,
        lugar: indice === 0 && dto.lugar !== undefined ? dto.lugar || null : sesion.lugar,
      }));
      this.validarSesiones(sesiones);
    }

    const {
      sesiones: _sesiones,
      fecha_inicio: _inicio,
      fecha_termino: _termino,
      lugar: _lugar,
      notificar: _notificar,
      mensaje_notificacion: _mensaje,
      ...datos
    } = dto;
    const actualizado = await this.prisma.$transaction(async (tx) => {
      if (sesiones) {
        const codigosReservados = new Set<string>();
        const existentes = await tx.sesion_actividad.findMany({
          where: { id_actividad },
          include: { _count: { select: { asistencias: true } } },
        });
        const idsEnviados = sesiones
          .map((sesion) => sesion.id_sesion)
          .filter((id): id is number => id !== undefined);
        if (new Set(idsEnviados).size !== idsEnviados.length) {
          throw new BadRequestException('No se puede incluir dos veces la misma sesión');
        }
        if (idsEnviados.some((id) => !existentes.some((sesion) => sesion.id_sesion === id))) {
          throw new BadRequestException('Una de las sesiones no pertenece a esta actividad');
        }
        for (const eliminada of existentes.filter((sesion) => !idsEnviados.includes(sesion.id_sesion))) {
          if (eliminada._count.asistencias) {
            throw new BadRequestException(
              `No se puede quitar «${eliminada.titulo}» porque ya tiene registros de asistencia`,
            );
          }
          await tx.sesion_actividad.delete({ where: { id_sesion: eliminada.id_sesion } });
        }
        for (const sesion of sesiones) {
          const { id_sesion, ...datosSesion } = sesion;
          if (id_sesion) {
            await tx.sesion_actividad.update({ where: { id_sesion }, data: datosSesion });
          } else {
            await tx.sesion_actividad.create({
              data: {
                ...datosSesion,
                id_actividad,
                codigo_asistencia: await this.codigoNuevo(codigosReservados),
              },
            });
          }
        }
      }

      const datosActualizacion: Prisma.actividadUpdateInput = { ...datos };
      if (sesiones) Object.assign(datosActualizacion, this.fechasResumen(sesiones));
      return tx.actividad.update({
        where: { id_actividad },
        data: datosActualizacion,
        include: { sesiones: { orderBy: { fecha_inicio: 'asc' } } },
      });
    });
    await this.recalcularInforme(id_actividad);
    return actualizado;
  }

  async eliminar(id_actividad: number) {
    const actividad = await this.prisma.actividad.findUnique({
      where: { id_actividad },
      include: { informe_cierre: { include: { archivos: true } } },
    });
    if (!actividad) throw new NotFoundException('Actividad no encontrada');
    await this.prisma.actividad.delete({ where: { id_actividad } });
    for (const archivo of actividad.informe_cierre?.archivos ?? []) {
      await unlink(join(this.carpeta, archivo.nombre_guardado)).catch(() => undefined);
    }
    return { mensaje: 'Actividad eliminada' };
  }

  // ---------- Inscripción y asistencia ----------

  async inscribirse(id_actividad: number, usuario: UsuarioToken) {
    const id_egresado = usuario.id_egresado;
    if (!id_egresado) throw new BadRequestException('Tu cuenta no está asociada a un egresado');
    const actividad = await this.existeOFalla(id_actividad);
    if ((actividad.fecha_termino ?? actividad.fecha_inicio) < new Date()) {
      throw new BadRequestException('La actividad ya terminó');
    }
    const clave = { id_actividad_id_egresado: { id_actividad, id_egresado } };
    // Transacción serializable: dos inscripciones simultáneas no pueden superar el cupo.
    await this.prisma.$transaction(
      async (tx) => {
        if (await tx.inscripcion_actividad.findUnique({ where: clave })) return;
        if (
          actividad.cupo != null &&
          (await tx.inscripcion_actividad.count({ where: { id_actividad } })) >= actividad.cupo
        ) {
          throw new BadRequestException('No quedan cupos disponibles para esta actividad');
        }
        await tx.inscripcion_actividad.create({ data: { id_actividad, id_egresado } });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
    await this.recalcularInforme(id_actividad);
    return { mensaje: 'Inscripción registrada' };
  }

  async cancelarInscripcion(id_actividad: number, usuario: UsuarioToken) {
    const id_egresado = usuario.id_egresado ?? -1;
    await this.prisma.$transaction(async (tx) => {
      const registro = await tx.inscripcion_actividad.findUnique({
        where: { id_actividad_id_egresado: { id_actividad, id_egresado } },
      });
      if (!registro) throw new NotFoundException('No estás inscrito en esta actividad');
      const asistio = await tx.asistencia_actividad.findFirst({
        where: {
          id_egresado,
          asistio: true,
          sesion: { is: { id_actividad } },
        },
      });
      if (asistio) throw new BadRequestException('Tu asistencia ya fue registrada');
      await tx.asistencia_actividad.deleteMany({
        where: { id_egresado, sesion: { is: { id_actividad } } },
      });
      await tx.inscripcion_actividad.delete({ where: { id_inscripcion: registro.id_inscripcion } });
    });
    await this.recalcularInforme(id_actividad);
    return { mensaje: 'Inscripción cancelada' };
  }

  // HU-08: cada código identifica una sesión, no toda la actividad.
  async registrarAsistenciaConCodigo(codigo: string, usuario: UsuarioToken) {
    if (!usuario.id_egresado) throw new BadRequestException('Tu cuenta no está asociada a un egresado');
    const sesion = await this.prisma.sesion_actividad.findUnique({
      where: { codigo_asistencia: codigo },
      include: { actividad: true },
    });
    if (!sesion) throw new NotFoundException('El código de asistencia no es válido');
    if (!this.enVentanaDeAsistencia(sesion)) {
      throw new BadRequestException(
        'La asistencia con código solo se puede registrar mientras la sesión está en curso',
      );
    }
    const { actividad, ...datosSesion } = sesion;
    const id_actividad = actividad.id_actividad;
    await this.exigirInformeAbierto(id_actividad, 'La actividad ya fue cerrada y no admite nuevas asistencias');
    await this.prisma.$transaction(
      async (tx) => {
        const claveInscripcion = { id_actividad_id_egresado: { id_actividad, id_egresado: usuario.id_egresado! } };
        const inscrito = await tx.inscripcion_actividad.findUnique({ where: claveInscripcion });
        if (!inscrito && actividad.cupo != null) {
          const total = await tx.inscripcion_actividad.count({ where: { id_actividad } });
          if (total >= actividad.cupo) throw new BadRequestException('No quedan cupos disponibles para esta actividad');
        }
        await tx.inscripcion_actividad.upsert({
          where: claveInscripcion,
          update: {},
          create: { id_actividad, id_egresado: usuario.id_egresado! },
        });
        await tx.asistencia_actividad.upsert({
          where: {
            id_sesion_id_egresado: {
              id_sesion: datosSesion.id_sesion,
              id_egresado: usuario.id_egresado!,
            },
          },
          update: { asistio: true },
          create: {
            id_sesion: datosSesion.id_sesion,
            id_egresado: usuario.id_egresado!,
            asistio: true,
          },
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
    await this.recalcularInforme(id_actividad);
    return {
      mensaje: `Asistencia registrada en «${actividad.nombre}», sesión «${datosSesion.titulo}»`,
      id_actividad,
      id_sesion: datosSesion.id_sesion,
    };
  }

  async regenerarCodigo(id_actividad: number, id_sesion?: number) {
    const sesion = await this.resolverSesion(id_actividad, id_sesion);
    const { codigo_asistencia } = await this.prisma.sesion_actividad.update({
      where: { id_sesion: sesion.id_sesion },
      data: { codigo_asistencia: await this.codigoNuevo() },
    });
    return { id_sesion: sesion.id_sesion, codigo_asistencia };
  }

  async registrarAsistencia(id_actividad: number, dto: RegistrarAsistenciaDto, id_sesion?: number) {
    const sesion = await this.resolverSesion(id_actividad, id_sesion);
    await this.exigirInformeAbierto(id_actividad);
    const egresado = await this.prisma.egresado.findUnique({ where: { rut: dto.rut } });
    if (!egresado) throw new NotFoundException(`No hay un egresado registrado con RUT ${dto.rut}`);
    const asistio = dto.asistio ?? true;
    const registro = await this.prisma.$transaction(async (tx) => {
      await tx.inscripcion_actividad.upsert({
        where: {
          id_actividad_id_egresado: { id_actividad, id_egresado: egresado.id_egresado },
        },
        update: {},
        create: { id_actividad, id_egresado: egresado.id_egresado },
      });
      return tx.asistencia_actividad.upsert({
        where: {
          id_sesion_id_egresado: { id_sesion: sesion.id_sesion, id_egresado: egresado.id_egresado },
        },
        update: { asistio },
        create: { id_sesion: sesion.id_sesion, id_egresado: egresado.id_egresado, asistio },
        include: { egresado: { select: SELECT_EGRESADO } },
      });
    });
    await this.recalcularInforme(id_actividad);
    return registro;
  }

  async marcarAsistencia(id_actividad: number, id_egresado: number, asistio: boolean, id_sesion?: number) {
    await this.exigirInformeAbierto(id_actividad);
    const sesion = await this.resolverSesion(id_actividad, id_sesion);
    const inscrito = await this.prisma.inscripcion_actividad.findUnique({
      where: { id_actividad_id_egresado: { id_actividad, id_egresado } },
    });
    if (!inscrito) throw new NotFoundException('El egresado no está inscrito en esta actividad');
    const actualizado = await this.prisma.asistencia_actividad.upsert({
      where: { id_sesion_id_egresado: { id_sesion: sesion.id_sesion, id_egresado } },
      update: { asistio },
      create: { id_sesion: sesion.id_sesion, id_egresado, asistio },
      include: { egresado: { select: SELECT_EGRESADO } },
    });
    await this.recalcularInforme(id_actividad);
    return actualizado;
  }

  async quitarAsistencia(id_actividad: number, id_egresado: number) {
    await this.exigirInformeAbierto(id_actividad);
    const registro = await this.prisma.inscripcion_actividad.findUnique({
      where: { id_actividad_id_egresado: { id_actividad, id_egresado } },
    });
    if (!registro) throw new NotFoundException('El egresado no está inscrito en esta actividad');
    await this.prisma.$transaction([
      this.prisma.asistencia_actividad.deleteMany({
        where: { id_egresado, sesion: { is: { id_actividad } } },
      }),
      this.prisma.inscripcion_actividad.delete({ where: { id_inscripcion: registro.id_inscripcion } }),
    ]);
    await this.recalcularInforme(id_actividad);
    return { mensaje: 'Registro eliminado' };
  }

  // ---------- Informe de cierre ----------

  async guardarInforme(id_actividad: number, dto: InformeCierreDto, autor: UsuarioToken) {
    const actividad = await this.existeOFalla(id_actividad);
    await this.exigirInformeAbierto(id_actividad);
    const totales = await this.totalesAsistencia(id_actividad);
    const datos = {
      objetivo: dto.objetivo || actividad.objetivo,
      flujo: dto.flujo,
      resultados: dto.resultados ?? null,
      observaciones: dto.observaciones ?? null,
      ...totales,
    };
    return this.prisma.informe_cierre.upsert({
      where: { id_actividad },
      update: datos,
      create: { ...datos, id_actividad, id_cuenta_autor: autor.sub },
      include: { archivos: true },
    });
  }

  listarInformes() {
    return this.prisma.informe_cierre.findMany({
      orderBy: { fecha_generacion: 'desc' },
      include: {
        actividad: { select: { id_actividad: true, nombre: true, tipo: true, fecha_inicio: true, lugar: true } },
        _count: { select: { archivos: true } },
      },
    });
  }

  async subirArchivo(id_actividad: number, archivo: Express.Multer.File | undefined, dto: SubirArchivoInformeDto) {
    if (!archivo) throw new BadRequestException('Debe adjuntar un archivo en el campo "archivo"');
    const informe = await this.prisma.informe_cierre.findUnique({ where: { id_actividad } });
    if (!informe) {
      throw new BadRequestException('Primero guarda el informe de cierre de la actividad');
    }
    if (informe.fecha_cierre) throw new BadRequestException(MENSAJE_CERRADO);
    const extension = extname(archivo.originalname).toLowerCase();
    if (!EXTENSIONES_PERMITIDAS[dto.tipo].includes(extension)) {
      throw new BadRequestException(
        dto.tipo === TipoArchivoInforme.INFORME
          ? 'El informe debe ser un PDF'
          : 'Las evidencias deben ser PDF, imágenes (JPG, PNG o WEBP) o planillas (CSV o Excel)',
      );
    }
    await mkdir(this.carpeta, { recursive: true });
    const nombre_guardado = `${randomUUID()}${extension}`;
    await writeFile(join(this.carpeta, nombre_guardado), archivo.buffer);
    return this.prisma.archivo_informe.create({
      data: {
        id_informe: informe.id_informe,
        tipo: dto.tipo,
        descripcion: dto.descripcion,
        nombre_original: archivo.originalname.slice(0, 255),
        nombre_guardado,
        mime: MIME_POR_EXTENSION[extension],
        tamano: archivo.size,
      },
    });
  }

  async leerArchivo(id_archivo: number) {
    const archivo = await this.prisma.archivo_informe.findUnique({ where: { id_archivo } });
    if (!archivo) throw new NotFoundException('Archivo no encontrado');
    const contenido = await readFile(join(this.carpeta, archivo.nombre_guardado)).catch(() => {
      throw new NotFoundException('El archivo ya no está en el servidor');
    });
    return { archivo, contenido };
  }

  async eliminarArchivo(id_archivo: number) {
    const archivo = await this.prisma.archivo_informe.findUnique({
      where: { id_archivo },
      include: { informe: { select: { fecha_cierre: true } } },
    });
    if (!archivo) throw new NotFoundException('Archivo no encontrado');
    if (archivo.informe.fecha_cierre) throw new BadRequestException(MENSAJE_CERRADO);
    await this.prisma.archivo_informe.delete({ where: { id_archivo } });
    await unlink(join(this.carpeta, archivo.nombre_guardado)).catch(() => undefined);
    return { mensaje: 'Archivo eliminado' };
  }

  /** Cierra el informe: congela la asistencia, archiva el PDF como anexo y lo devuelve para descargarlo. */
  async cerrarInforme(id_actividad: number) {
    const informe = await this.prisma.informe_cierre.findUnique({ where: { id_actividad } });
    if (!informe) throw new BadRequestException('Primero guarda el informe de cierre de la actividad');
    if (informe.fecha_cierre) throw new BadRequestException('El informe ya está cerrado');
    await this.prisma.informe_cierre.update({
      where: { id_actividad },
      data: { ...(await this.totalesAsistencia(id_actividad)), fecha_cierre: new Date() },
    });
    const { contenido, nombre } = await this.generarPdf(id_actividad);
    await mkdir(this.carpeta, { recursive: true });
    const nombre_guardado = `${randomUUID()}.pdf`;
    await writeFile(join(this.carpeta, nombre_guardado), contenido);
    await this.prisma.archivo_informe.create({
      data: {
        id_informe: informe.id_informe,
        tipo: TipoArchivoInforme.INFORME,
        descripcion: DESCRIPCION_PDF_CIERRE,
        nombre_original: nombre,
        nombre_guardado,
        mime: 'application/pdf',
        tamano: contenido.length,
      },
    });
    return { contenido, nombre };
  }

  /** Solo Jefatura: vuelve a abrir el informe y quita el PDF que se generó al cerrarlo. */
  async reabrirInforme(id_actividad: number) {
    const informe = await this.prisma.informe_cierre.findUnique({
      where: { id_actividad },
      include: { archivos: { where: { descripcion: DESCRIPCION_PDF_CIERRE } } },
    });
    if (!informe) throw new NotFoundException('La actividad no tiene informe de cierre');
    if (!informe.fecha_cierre) throw new BadRequestException('El informe no está cerrado');
    await this.prisma.$transaction([
      this.prisma.archivo_informe.deleteMany({ where: { id_archivo: { in: informe.archivos.map((a) => a.id_archivo) } } }),
      this.prisma.informe_cierre.update({ where: { id_actividad }, data: { fecha_cierre: null } }),
    ]);
    for (const archivo of informe.archivos) {
      await unlink(join(this.carpeta, archivo.nombre_guardado)).catch(() => undefined);
    }
    return { mensaje: 'Informe reabierto' };
  }

  /** PDF del informe con el formato institucional. */
  async generarPdf(id_actividad: number) {
    const a = await this.prisma.actividad.findUnique({
      where: { id_actividad },
      include: {
        inscripciones: {
          include: { egresado: { select: SELECT_EGRESADO } },
          orderBy: { egresado: { apellido_paterno: 'asc' } },
        },
        // Asistió quien tiene asistencia en al menos una sesión de la actividad.
        sesiones: { select: { asistencias: { where: { asistio: true }, select: { id_egresado: true } } } },
        _count: { select: { inscripciones: true } },
        encuestas: { select: { id_encuesta: true }, orderBy: { id_encuesta: 'asc' } },
        informe_cierre: {
          include: {
            archivos: { where: { NOT: { descripcion: DESCRIPCION_PDF_CIERRE } }, orderBy: { fecha_subida: 'asc' } },
            autor: { select: { correo: true, funcionario: { select: { nombres: true, apellido_paterno: true } } } },
          },
        },
      },
    });
    if (!a) throw new NotFoundException('Actividad no encontrada');
    const i = a.informe_cierre;
    const encuestas = await Promise.all(a.encuestas.map((e) => this.encuestas.resultados(e.id_encuesta)));
    const f = i?.autor.funcionario;
    const asistieron = new Set(a.sesiones.flatMap((s) => s.asistencias.map((x) => x.id_egresado)));
    const contenido = await generarPdfInforme({
      numero: `IC-${a.fecha_inicio.getFullYear()}-${String(i?.id_informe ?? 0).padStart(3, '0')}`,
      fecha_cierre: i?.fecha_cierre ?? null,
      elaborado_por: f ? `${f.nombres} ${f.apellido_paterno}` : (i?.autor.correo ?? null),
      actividad: a,
      informe: i,
      // Si el informe está cerrado, los totales son los que quedaron congelados al cerrarlo.
      total_inscritos: i?.fecha_cierre ? i.total_inscritos : a._count.inscripciones,
      asistentes: a.inscripciones
        .filter((r) => asistieron.has(r.id_egresado))
        .map(({ egresado: e }) => ({
          rut: e.rut,
          nombre: [e.nombres, e.apellido_paterno, e.apellido_materno].filter(Boolean).join(' '),
          anio_egreso: e.anio_egreso,
        })),
      encuestas,
      anexos: (i?.archivos ?? []).map((x) => ({ tipo: x.tipo, nombre: x.nombre_original, descripcion: x.descripcion })),
    });
    const base = a.nombre
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^A-Za-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .toLowerCase();
    return { contenido, nombre: `informe-cierre-${base || id_actividad}.pdf` };
  }

  // ---------- Apoyo ----------

  private async exigirInformeAbierto(id_actividad: number, mensaje = MENSAJE_CERRADO) {
    const informe = await this.prisma.informe_cierre.findUnique({
      where: { id_actividad },
      select: { fecha_cierre: true },
    });
    if (informe?.fecha_cierre) throw new BadRequestException(mensaje);
  }

  private async totalesAsistencia(id_actividad: number) {
    const [total_inscritos, asistentes] = await Promise.all([
      this.prisma.inscripcion_actividad.count({ where: { id_actividad } }),
      this.prisma.asistencia_actividad.findMany({
        where: { asistio: true, sesion: { is: { id_actividad } } },
        select: { id_egresado: true },
        distinct: ['id_egresado'],
      }),
    ]);
    const total_asistentes = asistentes.length;
    const porcentaje = total_inscritos ? (total_asistentes / total_inscritos) * 100 : 0;
    return {
      total_inscritos,
      total_asistentes,
      porcentaje_asistencia: new Prisma.Decimal(porcentaje.toFixed(2)),
    };
  }

  // El informe siempre refleja la asistencia vigente.
  private async recalcularInforme(id_actividad: number) {
    const informe = await this.prisma.informe_cierre.findUnique({
      where: { id_actividad },
      select: { id_informe: true, fecha_cierre: true },
    });
    if (informe && !informe.fecha_cierre) {
      await this.prisma.informe_cierre.update({
        where: { id_actividad },
        data: await this.totalesAsistencia(id_actividad),
      });
    }
  }

  private enVentanaDeAsistencia(a: { fecha_inicio: Date; fecha_termino: Date | null }) {
    const ahora = Date.now();
    const desde = a.fecha_inicio.getTime() - MARGEN_ANTES_MS;
    const hasta = fechaTerminoActividad(a).getTime();
    return ahora >= desde && ahora <= hasta;
  }

  private async codigoNuevo(codigosReservados = new Set<string>()): Promise<string> {
    for (let intento = 0; intento < 10; intento++) {
      const codigo = Array.from({ length: 6 }, () => ALFABETO_CODIGO[randomInt(ALFABETO_CODIGO.length)]).join('');
      const existe = await this.prisma.sesion_actividad.findUnique({ where: { codigo_asistencia: codigo } });
      if (!existe && !codigosReservados.has(codigo)) {
        codigosReservados.add(codigo);
        return codigo;
      }
    }
    throw new BadRequestException('No fue posible generar un código de asistencia, intenta de nuevo');
  }

  private normalizarSesiones(dto: {
    sesiones?: SesionActividadDto[];
    fecha_inicio?: string;
    fecha_termino?: string;
    lugar?: string;
  }): DatosSesion[] {
    const entradas =
      dto.sesiones?.length
        ? dto.sesiones
        : dto.fecha_inicio
          ? [
              {
                titulo: 'Sesión 1',
                fecha_inicio: dto.fecha_inicio,
                fecha_termino: dto.fecha_termino,
                lugar: dto.lugar,
              },
            ]
          : [];
    if (!entradas.length) {
      throw new BadRequestException('La actividad debe incluir al menos una sesión con fecha de inicio');
    }
    const sesiones = entradas.map((sesion) => ({
      id_sesion: sesion.id_sesion,
      titulo: sesion.titulo.trim(),
      fecha_inicio: new Date(sesion.fecha_inicio),
      fecha_termino: sesion.fecha_termino ? new Date(sesion.fecha_termino) : null,
      lugar: sesion.lugar?.trim() || null,
    }));
    this.validarSesiones(sesiones);
    return sesiones;
  }

  private validarSesiones(sesiones: DatosSesion[]) {
    if (!sesiones.length) throw new BadRequestException('La actividad debe tener al menos una sesión');
    for (const sesion of sesiones) {
      if (Number.isNaN(sesion.fecha_inicio.getTime())) {
        throw new BadRequestException(`La fecha de inicio de «${sesion.titulo}» no es válida`);
      }
      if (sesion.fecha_termino && sesion.fecha_termino < sesion.fecha_inicio) {
        throw new BadRequestException(`El término de «${sesion.titulo}» no puede ser anterior a su inicio`);
      }
    }
  }

  private fechasResumen(sesiones: DatosSesion[]) {
    const ordenadas = [...sesiones].sort((a, b) => a.fecha_inicio.getTime() - b.fecha_inicio.getTime());
    const fecha_inicio = ordenadas[0].fecha_inicio;
    const fecha_termino = ordenadas.reduce((ultima, sesion) => {
      const termino = fechaTerminoActividad(sesion);
      return termino > ultima ? termino : ultima;
    }, fechaTerminoActividad(ordenadas[0]));
    return { fecha_inicio, fecha_termino, lugar: ordenadas[0].lugar };
  }

  private async resolverSesion(id_actividad: number, id_sesion?: number) {
    if (id_sesion !== undefined) {
      const sesion = await this.prisma.sesion_actividad.findUnique({ where: { id_sesion } });
      if (!sesion || sesion.id_actividad !== id_actividad) {
        throw new NotFoundException('La sesión no pertenece a esta actividad');
      }
      return sesion;
    }
    const sesiones = await this.prisma.sesion_actividad.findMany({
      where: { id_actividad },
      orderBy: { fecha_inicio: 'asc' },
      take: 2,
    });
    if (!sesiones.length) throw new NotFoundException('La actividad no tiene sesiones');
    if (sesiones.length > 1) {
      throw new BadRequestException('Debes especificar la sesión para registrar asistencia');
    }
    return sesiones[0];
  }

  private async existeOFalla(id_actividad: number) {
    const actividad = await this.prisma.actividad.findUnique({ where: { id_actividad } });
    if (!actividad) throw new NotFoundException('Actividad no encontrada');
    return actividad;
  }

}
