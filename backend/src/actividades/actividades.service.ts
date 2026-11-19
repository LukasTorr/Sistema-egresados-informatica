import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, RolCuenta, TipoArchivoInforme } from '@prisma/client';
import { randomInt, randomUUID } from 'crypto';
import { mkdir, readFile, unlink, writeFile } from 'fs/promises';
import { extname, join, resolve } from 'path';
import { UsuarioToken } from '../common/decorators/usuario-actual.decorator';
import { PrismaService } from '../prisma/prisma.service';
import {
  ActualizarActividadDto,
  CrearActividadDto,
  InformeCierreDto,
  RegistrarAsistenciaDto,
  SubirArchivoInformeDto,
} from './dto/actividad.dto';

const MIME_PERMITIDOS: Record<TipoArchivoInforme, string[]> = {
  INFORME: ['application/pdf'],
  EVIDENCIA: ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'],
};

// Sin 0/O ni 1/I para que el código se lea sin confusiones al proyectarlo.
const ALFABETO_CODIGO = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
// El código sirve desde una hora antes del inicio hasta el término
// (o 4 horas después del inicio si la actividad no tiene término).
const MARGEN_ANTES_MS = 60 * 60 * 1000;
const DURACION_POR_DEFECTO_MS = 4 * 60 * 60 * 1000;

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
    config: ConfigService,
  ) {
    this.carpeta = resolve(config.get<string>('CARPETA_ARCHIVOS', 'uploads'), 'informes');
  }

  // ---------- Actividades ----------

  async crear(dto: CrearActividadDto, autor: UsuarioToken) {
    this.validarFechas(dto.fecha_inicio, dto.fecha_termino);
    return this.prisma.actividad.create({
      data: {
        ...dto,
        codigo_asistencia: await this.codigoNuevo(),
        fecha_inicio: new Date(dto.fecha_inicio),
        fecha_termino: dto.fecha_termino ? new Date(dto.fecha_termino) : undefined,
        id_cuenta_autor: autor.sub,
      },
    });
  }

  async listar(usuario: UsuarioToken, soloProximas = false) {
    const where: Prisma.actividadWhereInput = soloProximas
      ? { OR: [{ fecha_inicio: { gte: new Date() } }, { fecha_termino: { gte: new Date() } }] }
      : {};
    const actividades = await this.prisma.actividad.findMany({
      where,
      orderBy: { fecha_inicio: soloProximas ? 'asc' : 'desc' },
      include: {
        _count: { select: { asistencias: true, encuestas: true } },
        asistencias:
          usuario.rol === RolCuenta.EGRESADO
            ? { where: { id_egresado: usuario.id_egresado ?? -1 } }
            : { where: { asistio: true }, select: { id_asistencia: true } },
        informe_cierre: { select: { id_informe: true } },
        encuestas: {
          where: usuario.rol === RolCuenta.EGRESADO ? { activa: true } : {},
          select: { id_encuesta: true, titulo: true, modalidad: true, url_forms: true, activa: true },
        },
      },
    });
    return actividades.map(({ asistencias, _count, informe_cierre, codigo_asistencia, encuestas, ...a }) => {
      const cupos_disponibles = a.cupo == null ? null : Math.max(a.cupo - _count.asistencias, 0);
      if (usuario.rol === RolCuenta.EGRESADO) {
        const asistio = (asistencias[0] as any)?.asistio ?? false;
        return {
          ...a,
          total_inscritos: _count.asistencias,
          cupos_disponibles,
          inscrito: asistencias.length > 0,
          asistio,
          en_curso: this.enVentanaDeAsistencia(a),
          // HU-09: la encuesta de una actividad es solo para quienes asistieron.
          encuestas: asistio ? encuestas : [],
        };
      }
      return {
        ...a,
        encuestas,
        codigo_asistencia,
        total_inscritos: _count.asistencias,
        cupos_disponibles,
        total_asistentes: asistencias.length,
        tiene_informe: !!informe_cierre,
      };
    });
  }

  async obtener(id_actividad: number) {
    const actividad = await this.prisma.actividad.findUnique({
      where: { id_actividad },
      include: {
        autor: { select: { correo: true, funcionario: { select: { nombres: true, apellido_paterno: true } } } },
        asistencias: {
          include: { egresado: { select: SELECT_EGRESADO } },
          orderBy: { egresado: { apellido_paterno: 'asc' } },
        },
        encuestas: { select: { id_encuesta: true, titulo: true, modalidad: true, url_forms: true, activa: true } },
        informe_cierre: { include: { archivos: { orderBy: { fecha_subida: 'asc' } } } },
      },
    });
    if (!actividad) throw new NotFoundException('Actividad no encontrada');
    // Actividades creadas antes de que existiera el código de asistencia.
    if (!actividad.codigo_asistencia) {
      actividad.codigo_asistencia = (await this.regenerarCodigo(id_actividad)).codigo_asistencia;
    }
    return actividad;
  }

  async actualizar(id_actividad: number, dto: ActualizarActividadDto) {
    const actual = await this.existeOFalla(id_actividad);
    this.validarFechas(
      dto.fecha_inicio ?? actual.fecha_inicio.toISOString(),
      dto.fecha_termino ?? actual.fecha_termino?.toISOString(),
    );
    return this.prisma.actividad.update({
      where: { id_actividad },
      data: {
        ...dto,
        fecha_inicio: dto.fecha_inicio ? new Date(dto.fecha_inicio) : undefined,
        fecha_termino: dto.fecha_termino ? new Date(dto.fecha_termino) : undefined,
      },
    });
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
        if (await tx.asistencia.findUnique({ where: clave })) return;
        if (actividad.cupo != null && (await tx.asistencia.count({ where: { id_actividad } })) >= actividad.cupo) {
          throw new BadRequestException('No quedan cupos disponibles para esta actividad');
        }
        await tx.asistencia.create({ data: { id_actividad, id_egresado } });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
    return { mensaje: 'Inscripción registrada' };
  }

  async cancelarInscripcion(id_actividad: number, usuario: UsuarioToken) {
    const registro = await this.prisma.asistencia.findUnique({
      where: { id_actividad_id_egresado: { id_actividad, id_egresado: usuario.id_egresado ?? -1 } },
    });
    if (!registro) throw new NotFoundException('No estás inscrito en esta actividad');
    if (registro.asistio) throw new BadRequestException('Tu asistencia ya fue registrada');
    await this.prisma.asistencia.delete({ where: { id_asistencia: registro.id_asistencia } });
    return { mensaje: 'Inscripción cancelada' };
  }

  // HU-08: el egresado registra su asistencia con el código que se muestra en la actividad.
  async registrarAsistenciaConCodigo(codigo: string, usuario: UsuarioToken) {
    if (!usuario.id_egresado) throw new BadRequestException('Tu cuenta no está asociada a un egresado');
    const actividad = await this.prisma.actividad.findUnique({ where: { codigo_asistencia: codigo } });
    if (!actividad) throw new NotFoundException('El código de asistencia no es válido');
    if (!this.enVentanaDeAsistencia(actividad)) {
      throw new BadRequestException(
        'La asistencia con código solo se puede registrar mientras la actividad está en curso',
      );
    }
    const id_actividad = actividad.id_actividad;
    await this.prisma.asistencia.upsert({
      where: { id_actividad_id_egresado: { id_actividad, id_egresado: usuario.id_egresado } },
      update: { asistio: true },
      create: { id_actividad, id_egresado: usuario.id_egresado, asistio: true },
    });
    await this.recalcularInforme(id_actividad);
    return { mensaje: `Asistencia registrada en «${actividad.nombre}»`, id_actividad };
  }

  async regenerarCodigo(id_actividad: number) {
    await this.existeOFalla(id_actividad);
    const { codigo_asistencia } = await this.prisma.actividad.update({
      where: { id_actividad },
      data: { codigo_asistencia: await this.codigoNuevo() },
    });
    return { codigo_asistencia };
  }

  async registrarAsistencia(id_actividad: number, dto: RegistrarAsistenciaDto) {
    await this.existeOFalla(id_actividad);
    const egresado = await this.prisma.egresado.findUnique({ where: { rut: dto.rut } });
    if (!egresado) throw new NotFoundException(`No hay un egresado registrado con RUT ${dto.rut}`);
    const asistio = dto.asistio ?? true;
    const registro = await this.prisma.asistencia.upsert({
      where: { id_actividad_id_egresado: { id_actividad, id_egresado: egresado.id_egresado } },
      update: { asistio },
      create: { id_actividad, id_egresado: egresado.id_egresado, asistio },
      include: { egresado: { select: SELECT_EGRESADO } },
    });
    await this.recalcularInforme(id_actividad);
    return registro;
  }

  async marcarAsistencia(id_actividad: number, id_egresado: number, asistio: boolean) {
    const registro = await this.prisma.asistencia.findUnique({
      where: { id_actividad_id_egresado: { id_actividad, id_egresado } },
    });
    if (!registro) throw new NotFoundException('El egresado no está inscrito en esta actividad');
    const actualizado = await this.prisma.asistencia.update({
      where: { id_asistencia: registro.id_asistencia },
      data: { asistio },
      include: { egresado: { select: SELECT_EGRESADO } },
    });
    await this.recalcularInforme(id_actividad);
    return actualizado;
  }

  async quitarAsistencia(id_actividad: number, id_egresado: number) {
    const { count } = await this.prisma.asistencia.deleteMany({ where: { id_actividad, id_egresado } });
    if (!count) throw new NotFoundException('El egresado no está inscrito en esta actividad');
    await this.recalcularInforme(id_actividad);
    return { mensaje: 'Registro eliminado' };
  }

  // ---------- Informe de cierre ----------

  async guardarInforme(id_actividad: number, dto: InformeCierreDto, autor: UsuarioToken) {
    const actividad = await this.existeOFalla(id_actividad);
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
    if (!MIME_PERMITIDOS[dto.tipo].includes(archivo.mimetype)) {
      throw new BadRequestException(
        dto.tipo === TipoArchivoInforme.INFORME
          ? 'El informe debe ser un PDF'
          : 'Las evidencias deben ser PDF o imágenes (JPG, PNG o WEBP)',
      );
    }
    await mkdir(this.carpeta, { recursive: true });
    const nombre_guardado = `${randomUUID()}${extname(archivo.originalname).toLowerCase()}`;
    await writeFile(join(this.carpeta, nombre_guardado), archivo.buffer);
    return this.prisma.archivo_informe.create({
      data: {
        id_informe: informe.id_informe,
        tipo: dto.tipo,
        descripcion: dto.descripcion,
        nombre_original: archivo.originalname.slice(0, 255),
        nombre_guardado,
        mime: archivo.mimetype,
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
    const archivo = await this.prisma.archivo_informe.findUnique({ where: { id_archivo } });
    if (!archivo) throw new NotFoundException('Archivo no encontrado');
    await this.prisma.archivo_informe.delete({ where: { id_archivo } });
    await unlink(join(this.carpeta, archivo.nombre_guardado)).catch(() => undefined);
    return { mensaje: 'Archivo eliminado' };
  }

  // ---------- Apoyo ----------

  private async totalesAsistencia(id_actividad: number) {
    // Una sola consulta agrupada en vez de dos conteos.
    const grupos = await this.prisma.asistencia.groupBy({
      by: ['asistio'],
      where: { id_actividad },
      _count: { _all: true },
    });
    const total_asistentes = grupos.find((g) => g.asistio)?._count._all ?? 0;
    const total_inscritos = grupos.reduce((suma, g) => suma + g._count._all, 0);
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
      select: { id_informe: true },
    });
    if (informe) {
      await this.prisma.informe_cierre.update({
        where: { id_actividad },
        data: await this.totalesAsistencia(id_actividad),
      });
    }
  }

  private enVentanaDeAsistencia(a: { fecha_inicio: Date; fecha_termino: Date | null }) {
    const ahora = Date.now();
    const desde = a.fecha_inicio.getTime() - MARGEN_ANTES_MS;
    const hasta = (a.fecha_termino ?? new Date(a.fecha_inicio.getTime() + DURACION_POR_DEFECTO_MS)).getTime();
    return ahora >= desde && ahora <= hasta;
  }

  private async codigoNuevo(): Promise<string> {
    for (let intento = 0; intento < 10; intento++) {
      const codigo = Array.from({ length: 6 }, () => ALFABETO_CODIGO[randomInt(ALFABETO_CODIGO.length)]).join('');
      const existe = await this.prisma.actividad.findUnique({ where: { codigo_asistencia: codigo } });
      if (!existe) return codigo;
    }
    throw new BadRequestException('No fue posible generar un código de asistencia, intenta de nuevo');
  }

  private async existeOFalla(id_actividad: number) {
    const actividad = await this.prisma.actividad.findUnique({ where: { id_actividad } });
    if (!actividad) throw new NotFoundException('Actividad no encontrada');
    return actividad;
  }

  private validarFechas(inicio?: string, termino?: string) {
    if (inicio && termino && new Date(termino) < new Date(inicio)) {
      throw new BadRequestException('La fecha de término no puede ser anterior a la de inicio');
    }
  }
}
