import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ModalidadEncuesta, Prisma, RolCuenta, TipoDestinoNotificacion, TipoPregunta } from '@prisma/client';
import { UsuarioToken } from '../common/decorators/usuario-actual.decorator';
import { fechaTerminoActividad } from '../common/utils/actividad';
import { ComunicacionesService } from '../comunicaciones/comunicaciones.service';
import { PrismaService } from '../prisma/prisma.service';
import { ActualizarEncuestaDto, CrearEncuestaDto, ResponderEncuestaDto } from './dto/encuesta.dto';

const ESCALA = ['1', '2', '3', '4', '5'];

@Injectable()
export class EncuestasService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly comunicaciones: ComunicacionesService,
  ) {}

  async crear(dto: CrearEncuestaDto, autor: UsuarioToken) {
    const {
      preguntas = [],
      notificar,
      mensaje_notificacion,
      destinatarios_notificacion,
      ...datos
    } = dto;
    if (dto.modalidad === ModalidadEncuesta.FORMS && !dto.url_forms) {
      throw new BadRequestException('Para una encuesta en Google Forms debes indicar el enlace (url_forms)');
    }
    if (dto.modalidad === ModalidadEncuesta.PLATAFORMA && !preguntas.length) {
      throw new BadRequestException('Agrega al menos una pregunta a la encuesta');
    }
    for (const [i, p] of preguntas.entries()) {
      const opciones = (p.opciones ?? []).map((o) => o.trim()).filter(Boolean);
      if (p.tipo === TipoPregunta.OPCION_MULTIPLE && opciones.length < 2) {
        throw new BadRequestException(`La pregunta ${i + 1} necesita al menos 2 opciones`);
      }
    }
    if (
      dto.id_actividad &&
      !(await this.prisma.actividad.findUnique({ where: { id_actividad: dto.id_actividad } }))
    ) {
      throw new BadRequestException(`La actividad ${dto.id_actividad} no existe`);
    }

    if (notificar && destinatarios_notificacion === 'ASISTENTES' && !dto.id_actividad) {
      throw new BadRequestException('Para notificar solo a asistentes debe asociarse una actividad');
    }

    const creada = await this.prisma.encuesta.create({
      data: {
        ...datos,
        url_forms: dto.modalidad === ModalidadEncuesta.FORMS ? dto.url_forms : null,
        fecha_cierre: dto.fecha_cierre ? new Date(dto.fecha_cierre) : undefined,
        id_cuenta_autor: autor.sub,
        preguntas:
          dto.modalidad === ModalidadEncuesta.PLATAFORMA
            ? {
                create: preguntas.map((p, i) => ({
                  orden: i + 1,
                  enunciado: p.enunciado,
                  tipo: p.tipo,
                  obligatoria: p.obligatoria ?? true,
                  opciones:
                    p.tipo === TipoPregunta.OPCION_MULTIPLE
                      ? (p.opciones ?? []).map((o) => o.trim()).filter(Boolean)
                      : Prisma.JsonNull,
                })),
              }
            : undefined,
      },
      include: { preguntas: { orderBy: { orden: 'asc' } } },
    });
    if (notificar) {
      await this.comunicaciones.publicarNotificacionRecurso(
        {
          titulo: creada.titulo,
          contenido: mensaje_notificacion || creada.descripcion || creada.titulo,
          tipo_destino: TipoDestinoNotificacion.ENCUESTA,
          id_destino: creada.id_encuesta,
          id_actividad_asistentes:
            destinatarios_notificacion === 'ASISTENTES' ? creada.id_actividad ?? undefined : undefined,
        },
        autor,
      );
    }
    return creada;
  }

  async listar(usuario: UsuarioToken) {
    if (usuario.rol !== RolCuenta.EGRESADO) {
      const encuestas = await this.prisma.encuesta.findMany({
        orderBy: { fecha_creacion: 'desc' },
        include: {
          actividad: {
            select: {
              id_actividad: true,
              nombre: true,
              tipo: true,
              fecha_inicio: true,
              fecha_termino: true,
              sesiones: { select: { fecha_inicio: true, fecha_termino: true } },
            },
          },
          _count: { select: { respuestas: true, preguntas: true } },
        },
      });
      return encuestas.map((encuesta) => ({
        ...encuesta,
        disponible_para_responder: this.disponibleParaResponder(encuesta),
      }));
    }
    const encuestas = await this.prisma.encuesta.findMany({
      where: { AND: [this.filtroVigentes(), this.filtroParticipante(usuario)] },
      orderBy: { fecha_creacion: 'desc' },
      include: {
        actividad: {
          select: {
            id_actividad: true,
            nombre: true,
            tipo: true,
            fecha_inicio: true,
            fecha_termino: true,
            sesiones: { select: { fecha_inicio: true, fecha_termino: true } },
          },
        },
        respuestas: { where: { id_egresado: usuario.id_egresado ?? -1 }, select: { fecha: true } },
        _count: { select: { preguntas: true } },
      },
    });
    return encuestas.map(({ respuestas, ...encuesta }) => ({
      ...encuesta,
      respondida: respuestas.length > 0,
      disponible_para_responder: this.disponibleParaResponder(encuesta),
    }));
  }

  async obtener(id_encuesta: number, usuario: UsuarioToken) {
    const encuesta = await this.prisma.encuesta.findUnique({
      where: { id_encuesta },
      include: {
        preguntas: { orderBy: { orden: 'asc' } },
        actividad: {
          select: {
            id_actividad: true,
            nombre: true,
            tipo: true,
            fecha_inicio: true,
            fecha_termino: true,
            sesiones: { select: { fecha_inicio: true, fecha_termino: true } },
          },
        },
      },
    });
    if (!encuesta) throw new NotFoundException('Encuesta no encontrada');
    if (usuario.rol === RolCuenta.EGRESADO) {
      if (!this.estaVigente(encuesta)) throw new NotFoundException('La encuesta ya no está disponible');
      await this.exigirParticipacion(encuesta.id_actividad, usuario);
      this.exigirActividadFinalizada(encuesta);
      const respondida = await this.prisma.respuesta_encuesta.findUnique({
        where: { id_encuesta_id_egresado: { id_encuesta, id_egresado: usuario.id_egresado ?? -1 } },
      });
      return { ...encuesta, respondida: !!respondida };
    }
    return encuesta;
  }

  async actualizar(id_encuesta: number, dto: ActualizarEncuestaDto) {
    await this.existeOFalla(id_encuesta);
    return this.prisma.encuesta.update({
      where: { id_encuesta },
      data: { ...dto, fecha_cierre: dto.fecha_cierre ? new Date(dto.fecha_cierre) : undefined },
    });
  }

  async eliminar(id_encuesta: number) {
    await this.existeOFalla(id_encuesta);
    await this.prisma.encuesta.delete({ where: { id_encuesta } });
    return { mensaje: 'Encuesta eliminada' };
  }

  async responder(id_encuesta: number, dto: ResponderEncuestaDto, usuario: UsuarioToken) {
    if (!usuario.id_egresado) throw new ForbiddenException('Tu cuenta no está asociada a un egresado');
    const encuesta = await this.prisma.encuesta.findUnique({
      where: { id_encuesta },
      include: {
        preguntas: true,
        actividad: {
          select: {
            fecha_inicio: true,
            fecha_termino: true,
            sesiones: { select: { fecha_inicio: true, fecha_termino: true } },
          },
        },
      },
    });
    if (!encuesta || !this.estaVigente(encuesta)) {
      throw new NotFoundException('La encuesta no está disponible');
    }
    await this.exigirParticipacion(encuesta.id_actividad, usuario);
    if (encuesta.modalidad !== ModalidadEncuesta.PLATAFORMA) {
      throw new BadRequestException('Esta encuesta se responde en Google Forms');
    }
    this.exigirActividadFinalizada(encuesta);
    const ya = await this.prisma.respuesta_encuesta.findUnique({
      where: { id_encuesta_id_egresado: { id_encuesta, id_egresado: usuario.id_egresado } },
    });
    if (ya) throw new ConflictException('Ya respondiste esta encuesta');

    const porPregunta = new Map(dto.respuestas.map((r) => [r.id_pregunta, r.valor]));
    const errores: string[] = [];
    const detalle: { id_pregunta: number; valor: string }[] = [];
    for (const p of encuesta.preguntas.sort((a, b) => a.orden - b.orden)) {
      const valor = porPregunta.get(p.id_pregunta)?.trim();
      if (!valor) {
        if (p.obligatoria) errores.push(`La pregunta ${p.orden} es obligatoria`);
        continue;
      }
      if (p.tipo === TipoPregunta.SI_NO && !['SI', 'NO'].includes(valor.toUpperCase())) {
        errores.push(`La pregunta ${p.orden} se responde con SI o NO`);
      } else if (p.tipo === TipoPregunta.ESCALA && !ESCALA.includes(valor)) {
        errores.push(`La pregunta ${p.orden} se responde con un número del 1 al 5`);
      } else if (
        p.tipo === TipoPregunta.OPCION_MULTIPLE &&
        !((p.opciones as string[] | null) ?? []).includes(valor)
      ) {
        errores.push(`La respuesta de la pregunta ${p.orden} no es una de las opciones`);
      }
      detalle.push({
        id_pregunta: p.id_pregunta,
        valor: p.tipo === TipoPregunta.SI_NO ? valor.toUpperCase() : valor,
      });
    }
    if (errores.length) throw new BadRequestException(errores);

    await this.prisma.respuesta_encuesta.create({
      data: { id_encuesta, id_egresado: usuario.id_egresado, detalle: { create: detalle } },
    });
    return { mensaje: '¡Gracias! Tu respuesta quedó registrada.' };
  }

  async resultados(id_encuesta: number) {
    const encuesta = await this.prisma.encuesta.findUnique({
      where: { id_encuesta },
      include: {
        preguntas: { orderBy: { orden: 'asc' }, include: { respuestas: { select: { valor: true } } } },
        _count: { select: { respuestas: true } },
      },
    });
    if (!encuesta) throw new NotFoundException('Encuesta no encontrada');
    return {
      id_encuesta: encuesta.id_encuesta,
      titulo: encuesta.titulo,
      modalidad: encuesta.modalidad,
      url_forms: encuesta.url_forms,
      total_respuestas: encuesta._count.respuestas,
      preguntas: encuesta.preguntas.map((p) => {
        const valores = p.respuestas.map((r) => r.valor);
        const base = { id_pregunta: p.id_pregunta, orden: p.orden, enunciado: p.enunciado, tipo: p.tipo };
        if (p.tipo === TipoPregunta.TEXTO) return { ...base, textos: valores };
        const posibles =
          p.tipo === TipoPregunta.SI_NO
            ? ['SI', 'NO']
            : p.tipo === TipoPregunta.ESCALA
              ? ESCALA
              : ((p.opciones as string[] | null) ?? []);
        const conteo = posibles.map((opcion) => ({
          opcion,
          cantidad: valores.filter((v) => v === opcion).length,
        }));
        const promedio =
          p.tipo === TipoPregunta.ESCALA && valores.length
            ? Number((valores.reduce((s, v) => s + Number(v), 0) / valores.length).toFixed(2))
            : undefined;
        return { ...base, conteo, promedio };
      }),
    };
  }

  private filtroVigentes(): Prisma.encuestaWhereInput {
    return { activa: true, OR: [{ fecha_cierre: null }, { fecha_cierre: { gte: new Date() } }] };
  }

  // HU-09: una encuesta asociada a una actividad es solo para quienes asistieron.
  private filtroParticipante(usuario: UsuarioToken): Prisma.encuestaWhereInput {
    return {
      OR: [
        { id_actividad: null },
        {
          actividad: {
            is: {
              sesiones: {
                some: {
                  asistencias: {
                    some: { id_egresado: usuario.id_egresado ?? -1, asistio: true },
                  },
                },
              },
            },
          },
        },
      ],
    };
  }

  private async exigirParticipacion(id_actividad: number | null, usuario: UsuarioToken) {
    if (!id_actividad) return;
    const asistencia = await this.prisma.asistencia_actividad.findFirst({
      where: {
        id_egresado: usuario.id_egresado ?? -1,
        asistio: true,
        sesion: { is: { id_actividad } },
      },
    });
    if (!asistencia) {
      throw new ForbiddenException('Esta encuesta es solo para quienes asistieron a la actividad');
    }
  }

  private disponibleParaResponder(encuesta: {
    modalidad: ModalidadEncuesta;
    actividad?: {
      fecha_inicio: Date;
      fecha_termino: Date | null;
      sesiones?: { fecha_inicio: Date; fecha_termino: Date | null }[];
    } | null;
  }): boolean {
    return (
      encuesta.modalidad !== ModalidadEncuesta.PLATAFORMA ||
      !encuesta.actividad ||
      fechaTerminoActividad(encuesta.actividad) <= new Date()
    );
  }

  private exigirActividadFinalizada(encuesta: {
    modalidad: ModalidadEncuesta;
    actividad: {
      fecha_inicio: Date;
      fecha_termino: Date | null;
      sesiones?: { fecha_inicio: Date; fecha_termino: Date | null }[];
    } | null;
  }): void {
    if (!this.disponibleParaResponder(encuesta)) {
      throw new ForbiddenException('Esta encuesta estará disponible cuando termine la actividad');
    }
  }

  private estaVigente(e: { activa: boolean; fecha_cierre: Date | null }) {
    return e.activa && (!e.fecha_cierre || e.fecha_cierre >= new Date());
  }

  private async existeOFalla(id_encuesta: number) {
    const encuesta = await this.prisma.encuesta.findUnique({ where: { id_encuesta } });
    if (!encuesta) throw new NotFoundException('Encuesta no encontrada');
    return encuesta;
  }
}
