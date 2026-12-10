import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  EstadoLaboral,
  EstadoPerfil,
  ModalidadEncuesta,
  Prisma,
  RangoSueldo,
  RolCuenta,
} from '@prisma/client';
import { AuthService } from '../auth/auth.service';
import { UsuarioToken } from '../common/decorators/usuario-actual.decorator';
import { generarContrasenaTemporal } from '../common/utils/contrasena-temporal';
import { rangoPagina, respuestaPaginada } from '../common/utils/paginacion.dto';
import { CorreoService, DatosAccesoEgresado } from '../correo/correo.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  ActualizarCorreoDto,
  ActualizarTelefonoDto,
  CorreoDto,
  TelefonoDto,
} from './dto/contacto.dto';
import {
  ActualizarEgresadoDto,
  ActualizarMiPerfilDto,
  CAMPOS_EGRESO,
} from './dto/actualizar-egresado.dto';
import { CrearEgresadoDto } from './dto/crear-egresado.dto';
import { FiltroMetricasEgresadosDto } from './dto/filtro-metricas-egresados.dto';
import { FiltroEgresadosDto } from './dto/filtro-egresados.dto';
import {
  ActualizarSituacionLaboralDto,
  SituacionLaboralDto,
} from './dto/situacion-laboral.dto';

const INCLUDE_DETALLE = {
  especialidad: true,
  correos: { orderBy: [{ es_principal: 'desc' }, { id_correo: 'asc' }] },
  telefonos: { orderBy: [{ es_principal: 'desc' }, { id_telefono: 'asc' }] },
  situaciones: { orderBy: [{ es_actual: 'desc' }, { fecha_inicio: 'desc' }] },
  cuenta: { select: { id_cuenta: true, correo: true, activo: true } },
} satisfies Prisma.egresadoInclude;

const CAMPOS_AUDITADOS = [
  'rut',
  'nombres',
  'apellido_paterno',
  'apellido_materno',
  'id_especialidad',
  'ciudad_residencia',
  'anio_ingreso',
  'anio_egreso',
  'estado_perfil',
] as const;

const ETIQUETAS_ESTADO_LABORAL: Record<EstadoLaboral, string> = {
  [EstadoLaboral.EMPLEADO]: 'Empleado',
  [EstadoLaboral.INDEPENDIENTE]: 'Independiente',
  [EstadoLaboral.DESEMPLEADO]: 'Desempleado',
  [EstadoLaboral.ESTUDIANDO]: 'Estudiando',
  [EstadoLaboral.OTRO]: 'Otro',
};

const ETIQUETAS_RANGO_SUELDO: Record<RangoSueldo, string> = {
  [RangoSueldo.MENOS_500K]: 'Menos de $500 mil',
  [RangoSueldo.ENTRE_500K_1M]: '$500 mil a $1 millón',
  [RangoSueldo.ENTRE_1M_1_5M]: '$1 millón a $1,5 millones',
  [RangoSueldo.ENTRE_1_5M_2M]: '$1,5 a $2 millones',
  [RangoSueldo.ENTRE_2M_3M]: '$2 a $3 millones',
  [RangoSueldo.MAS_3M]: 'Más de $3 millones',
  [RangoSueldo.NO_INFORMA]: 'No informa',
};

const LIMITE_ACTIVIDADES_RECIENTES = 12;

type Tx = Prisma.TransactionClient;

/** Egresados con correo a los que todavía no se les crea cuenta (por ejemplo, cargados antes de la contraseña temporal). */
const WHERE_SIN_CUENTA: Prisma.egresadoWhereInput = { id_cuenta: null, correos: { some: {} } };
/** Egresados con cuenta activa que nunca han cambiado su contraseña temporal (no han ingresado). */
const WHERE_SIN_INGRESAR: Prisma.egresadoWhereInput = {
  cuenta: { is: { debe_cambiar_contrasena: true, activo: true } },
};

/** Resultado de crear o regenerar el acceso de un egresado. */
export interface ResultadoAcceso {
  correo: string;
  correo_enviado: boolean;
  /** Solo viene si el correo no se pudo enviar, para que la Secretaría se la entregue por otro medio. */
  contrasena_temporal?: string;
}

const UN_ANIO_MS = 365 * 24 * 60 * 60 * 1000;

/** Fecha hasta la que el egresado puede modificar sus datos de egreso (1 año desde su registro). */
export function limiteEdicionEgreso(fecha_creacion: Date): Date {
  return new Date(fecha_creacion.getTime() + UN_ANIO_MS);
}

@Injectable()
export class EgresadosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly correo: CorreoService,
  ) {}

  // HU-01: registrar
  async validarRegistro(dto: CrearEgresadoDto, tx: Tx = this.prisma): Promise<string[]> {
    const errores: string[] = [];
    if (!dto.correos?.length && !dto.telefonos?.length) {
      errores.push('Debe indicar al menos un correo o un teléfono de contacto');
    }
    if (dto.anio_ingreso && dto.anio_egreso && dto.anio_egreso < dto.anio_ingreso) {
      errores.push('anio_egreso no puede ser anterior a anio_ingreso');
    }
    if (await tx.egresado.findUnique({ where: { rut: dto.rut } })) {
      errores.push(`Ya existe un egresado con RUT ${dto.rut}`);
    }
    if (
      dto.id_especialidad &&
      !(await tx.especialidad.findUnique({ where: { id_especialidad: dto.id_especialidad } }))
    ) {
      errores.push(`La especialidad ${dto.id_especialidad} no existe`);
    }
    // La cuenta del egresado se crea con su correo principal (si no tiene correo, queda sin cuenta).
    if (dto.correos?.length) {
      const correoCuenta = this.correoPrincipal(dto.correos);
      if (await tx.cuenta.findUnique({ where: { correo: correoCuenta } })) {
        errores.push(`Ya existe una cuenta con el correo ${correoCuenta}`);
      }
    }
    return errores;
  }

  async crear(dto: CrearEgresadoDto, autor?: UsuarioToken) {
    const errores = await this.validarRegistro(dto);
    if (errores.length) throw new BadRequestException(errores);

    const { egresado, acceso } = await this.prisma.$transaction((tx) =>
      this.crearEnTransaccion(tx, dto, autor),
    );
    return { ...egresado, acceso: acceso ? await this.enviarAcceso(acceso) : null };
  }

  /**
   * Crea el egresado y, si tiene correo, su cuenta con una contraseña temporal aleatoria.
   * El correo con la contraseña se envía fuera de la transacción (ver enviarAcceso), cuando ya quedó guardado.
   */
  async crearEnTransaccion(tx: Tx, dto: CrearEgresadoDto, autor?: UsuarioToken) {
    const { correos = [], telefonos = [], situacion_laboral, ...datos } = dto;

    let id_cuenta: number | undefined;
    let acceso: DatosAccesoEgresado | null = null;
    if (correos.length) {
      const contrasena = generarContrasenaTemporal();
      const correo = this.correoPrincipal(correos);
      const cuenta = await tx.cuenta.create({
        data: {
          correo,
          contrasena_hash: await AuthService.hashContrasena(contrasena),
          rol: RolCuenta.EGRESADO,
          debe_cambiar_contrasena: true,
        },
      });
      id_cuenta = cuenta.id_cuenta;
      acceso = { correo, contrasena, nombres: datos.nombres, rut: datos.rut };
    }

    const egresado = await tx.egresado.create({
      data: {
        ...datos,
        id_cuenta,
        estado_perfil: this.calcularEstadoPerfil(datos),
        correos: { create: this.marcarPrincipal(correos) },
        telefonos: { create: this.marcarPrincipal(telefonos) },
        situaciones: { create: { ...this.situacionAPrisma(situacion_laboral), es_actual: true } },
      },
      include: INCLUDE_DETALLE,
    });

    await tx.movimiento_perfil.create({
      data: {
        id_egresado: egresado.id_egresado,
        id_cuenta_autor: autor?.sub,
        campo: 'registro',
        valor_nuevo: id_cuenta ? 'Egresado registrado con cuenta y contraseña temporal' : 'Egresado registrado',
      },
    });
    return { egresado, acceso };
  }

  /** Envía por correo el usuario y la contraseña temporal. */
  async enviarAcceso(acceso: DatosAccesoEgresado): Promise<ResultadoAcceso> {
    const enviado = await this.correo.enviarAccesoEgresado(acceso);
    return {
      correo: acceso.correo,
      correo_enviado: enviado,
      ...(enviado ? {} : { contrasena_temporal: acceso.contrasena }),
    };
  }

  /**
   * Genera una nueva contraseña temporal y la envía por correo. Si el egresado todavía no tiene cuenta
   * (por ejemplo, se registró sin correo y después se le agregó uno) se la crea con su correo principal.
   */
  /** Cuántos egresados ya cargados todavía no reciben (o no han usado) su contraseña temporal. */
  async accesosPendientes() {
    const [sin_cuenta, sin_ingresar, sin_correo] = await Promise.all([
      this.prisma.egresado.count({ where: WHERE_SIN_CUENTA }),
      this.prisma.egresado.count({ where: WHERE_SIN_INGRESAR }),
      this.prisma.egresado.count({ where: { id_cuenta: null, correos: { none: {} } } }),
    ]);
    return { sin_cuenta, sin_ingresar, sin_correo, correo_habilitado: this.correo.habilitado };
  }

  /**
   * Envía la contraseña temporal a todos los egresados sin cuenta (se les crea) y, si se pide, a los que
   * tienen cuenta pero nunca han ingresado (se les genera una nueva). Se envían de a 5 en paralelo.
   */
  async enviarAccesosPendientes(autor: UsuarioToken, incluirSinIngresar: boolean) {
    if (!this.correo.habilitado) {
      throw new BadRequestException(
        'El envío de correos está desactivado (SMTP_HOST vacío en backend/.env). Configúralo antes de enviar.',
      );
    }
    const pendientes = await this.prisma.egresado.findMany({
      where: incluirSinIngresar ? { OR: [WHERE_SIN_CUENTA, WHERE_SIN_INGRESAR] } : WHERE_SIN_CUENTA,
      select: { id_egresado: true, rut: true, nombres: true, apellido_paterno: true },
      orderBy: { id_egresado: 'asc' },
    });

    let enviados = 0;
    const fallidos: { id_egresado: number; rut: string; nombre: string; motivo: string }[] = [];
    const cola = [...pendientes];
    const trabajador = async () => {
      for (let e = cola.shift(); e; e = cola.shift()) {
        try {
          const r = await this.generarAcceso(e.id_egresado, autor);
          if (r.correo_enviado) {
            enviados++;
            continue;
          }
          fallidos.push({ ...this.filaFallo(e), motivo: `No se pudo enviar el correo a ${r.correo}` });
        } catch (err) {
          fallidos.push({ ...this.filaFallo(e), motivo: (err as Error).message });
        }
      }
    };
    await Promise.all(Array.from({ length: 5 }, trabajador));
    fallidos.sort((a, b) => a.id_egresado - b.id_egresado);
    return { procesados: pendientes.length, enviados, fallidos };
  }

  private filaFallo(e: { id_egresado: number; rut: string; nombres: string; apellido_paterno: string }) {
    return { id_egresado: e.id_egresado, rut: e.rut, nombre: `${e.nombres} ${e.apellido_paterno}` };
  }

  async generarAcceso(id_egresado: number, autor: UsuarioToken): Promise<ResultadoAcceso> {
    const egresado = await this.prisma.egresado.findUnique({
      where: { id_egresado },
      include: {
        cuenta: true,
        correos: { orderBy: [{ es_principal: 'desc' }, { id_correo: 'asc' }] },
      },
    });
    if (!egresado) throw new NotFoundException('Egresado no encontrado');

    const contrasena = generarContrasenaTemporal();
    const contrasena_hash = await AuthService.hashContrasena(contrasena);
    let correo: string;

    if (egresado.cuenta) {
      if (!egresado.cuenta.activo) {
        throw new BadRequestException('La cuenta del egresado está desactivada. Actívala antes de enviarle una contraseña.');
      }
      correo = egresado.cuenta.correo;
      await this.prisma.$transaction([
        this.prisma.cuenta.update({
          where: { id_cuenta: egresado.cuenta.id_cuenta },
          data: { contrasena_hash, debe_cambiar_contrasena: true },
        }),
        this.prisma.movimiento_perfil.create({
          data: { id_egresado, id_cuenta_autor: autor.sub, campo: 'cuenta', valor_nuevo: 'Nueva contraseña temporal enviada' },
        }),
      ]);
    } else {
      correo = egresado.correos[0]?.correo;
      if (!correo) {
        throw new BadRequestException('El egresado no tiene correo registrado. Agrégale uno para crear su cuenta.');
      }
      if (await this.prisma.cuenta.findUnique({ where: { correo } })) {
        throw new ConflictException(`El correo ${correo} ya lo usa otra cuenta`);
      }
      await this.prisma.$transaction(async (tx) => {
        const cuenta = await tx.cuenta.create({
          data: { correo, contrasena_hash, rol: RolCuenta.EGRESADO, debe_cambiar_contrasena: true },
        });
        await tx.egresado.update({ where: { id_egresado }, data: { id_cuenta: cuenta.id_cuenta } });
        await this.registrarMovimiento(tx, id_egresado, autor, 'cuenta', null, 'Cuenta creada con contraseña temporal');
      });
    }

    return this.enviarAcceso({ correo, contrasena, nombres: egresado.nombres, rut: egresado.rut });
  }

  // HU-02: consultar
  async listar(filtro: FiltroEgresadosDto) {
    const rango =
      filtro.anio_egreso_desde || filtro.anio_egreso_hasta
        ? { gte: filtro.anio_egreso_desde, lte: filtro.anio_egreso_hasta }
        : undefined;
    const where: Prisma.egresadoWhereInput = {
      id_especialidad: filtro.id_especialidad,
      anio_egreso: filtro.anio_egreso ?? rango,
      estado_perfil: filtro.estado_perfil,
    };
    if (filtro.estado_laboral) {
      where.situaciones = { some: { es_actual: true, estado_laboral: filtro.estado_laboral } };
    }
    if (filtro.busqueda?.trim()) {
      const texto = filtro.busqueda.trim();
      where.OR = [
        { rut: { contains: texto.replace(/\./g, '') } },
        { nombres: { contains: texto } },
        { apellido_paterno: { contains: texto } },
        { apellido_materno: { contains: texto } },
      ];
    }

    const [total, datos] = await this.prisma.$transaction([
      this.prisma.egresado.count({ where }),
      this.prisma.egresado.findMany({
        where,
        include: {
          especialidad: true,
          correos: { where: { es_principal: true } },
          telefonos: { where: { es_principal: true } },
          situaciones: { where: { es_actual: true } },
        },
        orderBy: [{ apellido_paterno: 'asc' }, { nombres: 'asc' }],
        ...rangoPagina(filtro),
      }),
    ]);

    return respuestaPaginada(filtro, total, datos);
  }

  // Panel de Jefatura: cifras reales del directorio (antes eran valores de ejemplo).
  async metricas(filtro: FiltroMetricasEgresadosDto = {}) {
    if (
      filtro.anio_egreso_desde !== undefined &&
      filtro.anio_egreso_hasta !== undefined &&
      filtro.anio_egreso_desde > filtro.anio_egreso_hasta
    ) {
      throw new BadRequestException('anio_egreso_desde no puede ser mayor que anio_egreso_hasta');
    }

    const rangoAnioEgreso = {
      ...(filtro.anio_egreso_desde !== undefined ? { gte: filtro.anio_egreso_desde } : {}),
      ...(filtro.anio_egreso_hasta !== undefined ? { lte: filtro.anio_egreso_hasta } : {}),
    };
    const whereCohorte: Prisma.egresadoWhereInput =
      Object.keys(rangoAnioEgreso).length > 0 ? { anio_egreso: rangoAnioEgreso } : {};
    const whereEgresadoConCorreo: Prisma.egresadoWhereInput = {
      ...whereCohorte,
      correos: { some: {} },
    };
    const whereEgresadoConTelefono: Prisma.egresadoWhereInput = {
      ...whereCohorte,
      telefonos: { some: {} },
    };
    const whereEgresadoConContacto: Prisma.egresadoWhereInput = {
      ...whereCohorte,
      OR: [{ correos: { some: {} } }, { telefonos: { some: {} } }],
    };
    const fechaActualizacionDesde = new Date();
    fechaActualizacionDesde.setFullYear(fechaActualizacionDesde.getFullYear() - 1);
    const whereActualizadoReciente: Prisma.egresadoWhereInput = {
      ...whereCohorte,
      fecha_actualizacion: { gte: fechaActualizacionDesde },
    };
    const whereSituacionActual: Prisma.egresadoWhereInput = {
      ...whereCohorte,
      situaciones: { some: { es_actual: true } },
    };
    const conTrabajo = [EstadoLaboral.EMPLEADO, EstadoLaboral.INDEPENDIENTE];
    const [
      total,
      completos,
      conSituacion,
      trabajando,
      participantes,
      encuestados,
      informes,
      conCorreo,
      conTelefono,
      conContacto,
      perfilesActualizados,
    ] =
      await this.prisma.$transaction([
        this.prisma.egresado.count({ where: whereCohorte }),
        this.prisma.egresado.count({ where: { ...whereCohorte, estado_perfil: EstadoPerfil.ACTIVO } }),
        this.prisma.egresado.count({ where: whereSituacionActual }),
        this.prisma.egresado.count({
          where: {
            ...whereCohorte,
            situaciones: { some: { es_actual: true, estado_laboral: { in: conTrabajo } } },
          },
        }),
        this.prisma.egresado.count({
          where: { ...whereCohorte, asistencias: { some: { asistio: true } } },
        }),
        this.prisma.egresado.count({ where: { ...whereCohorte, respuestas: { some: {} } } }),
        this.prisma.informe_cierre.aggregate({ _avg: { porcentaje_asistencia: true }, _count: { _all: true } }),
        this.prisma.egresado.count({ where: whereEgresadoConCorreo }),
        this.prisma.egresado.count({ where: whereEgresadoConTelefono }),
        this.prisma.egresado.count({ where: whereEgresadoConContacto }),
        this.prisma.egresado.count({ where: whereActualizadoReciente }),
      ]);
    const porcentaje = (parte: number, base: number) => (base ? Math.round((parte / base) * 100) : 0);

    const [gruposEspecialidad, gruposAnio, gruposCiudad] = await Promise.all([
      this.prisma.egresado.groupBy({
        by: ['id_especialidad'],
        _count: { _all: true },
        where: whereCohorte,
      }),
      this.prisma.egresado.groupBy({
        by: ['anio_egreso'],
        _count: { _all: true },
        where: whereCohorte,
      }),
      this.prisma.egresado.groupBy({
        by: ['ciudad_residencia'],
        _count: { _all: true },
        where: whereCohorte,
      }),
    ]);

    const idsEspecialidad = gruposEspecialidad
      .map((grupo) => grupo.id_especialidad)
      .filter((id): id is number => id !== null);
    const especialidades = await this.prisma.especialidad.findMany({
      where: { id_especialidad: { in: idsEspecialidad } },
      select: { id_especialidad: true, nombre: true },
    });
    const nombresEspecialidad = new Map(especialidades.map((e) => [e.id_especialidad, e.nombre]));
    const porEspecialidad = gruposEspecialidad
      .map((grupo) => ({
        especialidad: grupo.id_especialidad
          ? nombresEspecialidad.get(grupo.id_especialidad) ?? 'Sin especialidad'
          : 'Sin especialidad',
        cantidad: grupo._count._all,
      }))
      .sort((a, b) => b.cantidad - a.cantidad || a.especialidad.localeCompare(b.especialidad));

    const porAnioEgreso = gruposAnio
      .map((grupo) => ({
        anio_egreso: grupo.anio_egreso,
        etiqueta: grupo.anio_egreso === null ? 'Sin especificar' : String(grupo.anio_egreso),
        cantidad: grupo._count._all,
      }))
      .sort((a, b) => {
        if (a.anio_egreso === null) return b.anio_egreso === null ? 0 : 1;
        if (b.anio_egreso === null) return -1;
        return a.anio_egreso - b.anio_egreso;
      });

    const ciudades = new Map<string, number>();
    for (const grupo of gruposCiudad) {
      const ciudad = grupo.ciudad_residencia?.trim() || 'Sin especificar';
      ciudades.set(ciudad, (ciudades.get(ciudad) ?? 0) + grupo._count._all);
    }
    const porCiudad = Array.from(ciudades, ([ciudad, cantidad]) => ({ ciudad, cantidad })).sort(
      (a, b) => b.cantidad - a.cantidad || a.ciudad.localeCompare(b.ciudad),
    );

    const estadosLaborales = Object.values(EstadoLaboral);
    const rangosSueldo = Object.values(RangoSueldo);
    const [conteosEstadoLaboral, conteosRangoSueldo, sueldosConDato] = await Promise.all([
      Promise.all(
        estadosLaborales.map((estado_laboral) =>
          this.prisma.egresado.count({
            where: { ...whereCohorte, situaciones: { some: { es_actual: true, estado_laboral } } },
          }),
        ),
      ),
      Promise.all(
        rangosSueldo.map((rango_sueldo) =>
          this.prisma.egresado.count({
            where: { ...whereCohorte, situaciones: { some: { es_actual: true, rango_sueldo } } },
          }),
        ),
      ),
      this.prisma.egresado.count({
        where: {
          ...whereCohorte,
          situaciones: {
            some: { es_actual: true, rango_sueldo: { notIn: [RangoSueldo.NO_INFORMA] } },
          },
        },
      }),
    ]);

    const actividadesRecientes = await this.prisma.actividad.findMany({
      where: { fecha_inicio: { lte: new Date() } },
      orderBy: [{ fecha_inicio: 'desc' }, { id_actividad: 'desc' }],
      take: LIMITE_ACTIVIDADES_RECIENTES,
      select: {
        id_actividad: true,
        nombre: true,
        fecha_inicio: true,
        _count: {
          select: {
            inscripciones: {
              where:
                Object.keys(rangoAnioEgreso).length > 0
                  ? { egresado: { is: { anio_egreso: rangoAnioEgreso } } }
                  : {},
            },
          },
        },
        sesiones: {
          select: {
            asistencias: {
              where: {
                asistio: true,
                ...(Object.keys(rangoAnioEgreso).length
                  ? { egresado: { is: { anio_egreso: rangoAnioEgreso } } }
                  : {}),
              },
              select: { id_egresado: true },
            },
          },
        },
        encuestas: {
          where: { modalidad: ModalidadEncuesta.PLATAFORMA },
          select: {
            _count: {
              select: {
                respuestas: {
                  where:
                    Object.keys(rangoAnioEgreso).length > 0
                      ? { egresado: { is: { anio_egreso: rangoAnioEgreso } } }
                      : {},
                },
              },
            },
          },
        },
      },
    });

    return {
      total_egresados: total,
      perfiles_completos: completos,
      porcentaje_perfiles_completos: porcentaje(completos, total),
      con_situacion_laboral: conSituacion,
      porcentaje_empleabilidad: porcentaje(trabajando, conSituacion),
      participantes_actividades: participantes,
      porcentaje_participacion: porcentaje(participantes, total),
      egresados_encuestados: encuestados,
      porcentaje_respuesta_encuestas: porcentaje(encuestados, total),
      informes_cierre: informes._count._all,
      asistencia_promedio: Math.round(Number(informes._avg.porcentaje_asistencia ?? 0)),
      contactabilidad: {
        total_egresados: total,
        con_correo: conCorreo,
        porcentaje_con_correo: porcentaje(conCorreo, total),
        con_telefono: conTelefono,
        porcentaje_con_telefono: porcentaje(conTelefono, total),
        con_dato_contacto: conContacto,
        porcentaje_con_dato_contacto: porcentaje(conContacto, total),
        perfiles_actualizados_12_meses: perfilesActualizados,
        porcentaje_actualizados_12_meses: porcentaje(perfilesActualizados, total),
      },
      demografia: {
        por_especialidad: porEspecialidad,
        por_anio_egreso: porAnioEgreso,
        por_ciudad: porCiudad,
      },
      empleabilidad: {
        total_egresados: total,
        por_estado_actual: [
          ...estadosLaborales.map((estado_laboral, i) => ({
            estado_laboral,
            etiqueta: ETIQUETAS_ESTADO_LABORAL[estado_laboral],
            cantidad: conteosEstadoLaboral[i],
            porcentaje: porcentaje(conteosEstadoLaboral[i], total),
          })),
          {
            estado_laboral: null,
            etiqueta: 'Sin informar',
            cantidad: Math.max(total - conSituacion, 0),
            porcentaje: porcentaje(Math.max(total - conSituacion, 0), total),
          },
        ],
      },
      sueldos: {
        total_con_situacion_actual: conSituacion,
        con_dato: sueldosConDato,
        porcentaje_con_dato: porcentaje(sueldosConDato, conSituacion),
        sin_dato: Math.max(conSituacion - sueldosConDato, 0),
        porcentaje_sin_dato: porcentaje(Math.max(conSituacion - sueldosConDato, 0), conSituacion),
        distribucion_por_rango: rangosSueldo.map((rango_sueldo, i) => ({
          rango_sueldo,
          etiqueta: ETIQUETAS_RANGO_SUELDO[rango_sueldo],
          cantidad: conteosRangoSueldo[i],
          porcentaje: porcentaje(conteosRangoSueldo[i], conSituacion),
        })),
      },
      participacion: {
        actividades_recientes: actividadesRecientes.map((actividad) => ({
          id_actividad: actividad.id_actividad,
          nombre: actividad.nombre,
          fecha_inicio: actividad.fecha_inicio,
          total_inscritos: actividad._count.inscripciones,
          total_asistentes: new Set(
            actividad.sesiones.flatMap((sesion) => sesion.asistencias.map((asistencia) => asistencia.id_egresado)),
          ).size,
          respuestas_encuestas_internas: actividad.encuestas.reduce(
            (suma, encuesta) => suma + encuesta._count.respuestas,
            0,
          ),
        })),
      },
    };
  }

  async obtener(id_egresado: number) {
    const egresado = await this.prisma.egresado.findUnique({
      where: { id_egresado },
      include: INCLUDE_DETALLE,
    });
    if (!egresado) throw new NotFoundException('Egresado no encontrado');
    const limite = limiteEdicionEgreso(egresado.fecha_creacion);
    const situacionActual = egresado.situaciones.find((situacion) => situacion.es_actual);
    const movimientoSituacion = situacionActual
      ? await this.prisma.movimiento_perfil.findFirst({
          where: { id_egresado, campo: 'situacion_laboral' },
          orderBy: { fecha: 'desc' },
          select: { fecha: true },
        })
      : null;
    return {
      ...egresado,
      edicion_egreso_hasta: limite,
      puede_editar_egreso: limite > new Date(),
      ultima_actualizacion_situacion_laboral: movimientoSituacion?.fecha ?? (situacionActual ? egresado.fecha_creacion : null),
    };
  }

  // El egresado edita su perfil; los datos de egreso solo durante el primer año.
  async actualizarMiPerfil(usuario: UsuarioToken, dto: ActualizarMiPerfilDto) {
    const id_egresado = this.idPropio(usuario);
    const actual = await this.existeOFalla(id_egresado);
    const tocaEgreso = CAMPOS_EGRESO.some(
      (campo) => dto[campo] !== undefined && dto[campo] !== actual[campo],
    );
    if (tocaEgreso && limiteEdicionEgreso(actual.fecha_creacion) <= new Date()) {
      throw new ForbiddenException(
        'Ya pasó el año que tenías para modificar tus datos de egreso. Pide el cambio a la Secretaría.',
      );
    }
    return this.actualizar(id_egresado, dto, usuario);
  }

  async historial(id_egresado: number) {
    await this.existeOFalla(id_egresado);
    return this.prisma.movimiento_perfil.findMany({
      where: { id_egresado },
      include: { autor: { select: { id_cuenta: true, correo: true, rol: true } } },
      orderBy: { fecha: 'desc' },
    });
  }

  // HU-02: actualizar
  async actualizar(
    id_egresado: number,
    dto: ActualizarEgresadoDto | ActualizarMiPerfilDto,
    autor: UsuarioToken,
  ) {
    const actual = await this.existeOFalla(id_egresado);
    const datos = dto as ActualizarEgresadoDto;

    if (datos.rut && datos.rut !== actual.rut) {
      if (await this.prisma.egresado.findUnique({ where: { rut: datos.rut } })) {
        throw new ConflictException(`Ya existe un egresado con RUT ${datos.rut}`);
      }
    }
    if (
      datos.id_especialidad &&
      !(await this.prisma.especialidad.findUnique({
        where: { id_especialidad: datos.id_especialidad },
      }))
    ) {
      throw new BadRequestException(`La especialidad ${datos.id_especialidad} no existe`);
    }
    const ingreso = datos.anio_ingreso ?? actual.anio_ingreso;
    const egreso = datos.anio_egreso ?? actual.anio_egreso;
    if (ingreso && egreso && egreso < ingreso) {
      throw new BadRequestException('anio_egreso no puede ser anterior a anio_ingreso');
    }

    const cambios = CAMPOS_AUDITADOS.filter(
      (campo) => datos[campo] !== undefined && datos[campo] !== actual[campo],
    );
    if (!cambios.length) return this.obtener(id_egresado);

    return this.prisma.$transaction(async (tx) => {
      await tx.movimiento_perfil.createMany({
        data: cambios.map((campo) => ({
          id_egresado,
          id_cuenta_autor: autor.sub,
          campo,
          valor_anterior: actual[campo]?.toString() ?? null,
          valor_nuevo: datos[campo]?.toString() ?? null,
        })),
      });
      return tx.egresado.update({
        where: { id_egresado },
        data: Object.fromEntries(cambios.map((campo) => [campo, datos[campo]])),
        include: INCLUDE_DETALLE,
      });
    });
  }

  async agregarCorreo(id_egresado: number, dto: CorreoDto, autor: UsuarioToken) {
    await this.existeOFalla(id_egresado);
    const repetido = await this.prisma.egresado_correo.findUnique({
      where: { id_egresado_correo: { id_egresado, correo: dto.correo } },
    });
    if (repetido) throw new ConflictException('El egresado ya tiene registrado ese correo');

    const cantidad = await this.prisma.egresado_correo.count({ where: { id_egresado } });
    return this.prisma.$transaction(async (tx) => {
      const es_principal = dto.es_principal || cantidad === 0;
      if (es_principal) {
        await tx.egresado_correo.updateMany({ where: { id_egresado }, data: { es_principal: false } });
      }
      await this.registrarMovimiento(tx, id_egresado, autor, 'correo', null, dto.correo);
      return tx.egresado_correo.create({ data: { ...dto, id_egresado, es_principal } });
    });
  }

  async actualizarCorreo(
    id_egresado: number,
    id_correo: number,
    dto: ActualizarCorreoDto,
    autor: UsuarioToken,
  ) {
    const actual = await this.prisma.egresado_correo.findFirst({ where: { id_correo, id_egresado } });
    if (!actual) throw new NotFoundException('Correo no encontrado para este egresado');
    if (dto.es_principal === false && actual.es_principal) {
      throw new BadRequestException('Marca otro correo como principal en lugar de desmarcar este');
    }
    if (dto.correo && dto.correo !== actual.correo) {
      const repetido = await this.prisma.egresado_correo.findUnique({
        where: { id_egresado_correo: { id_egresado, correo: dto.correo } },
      });
      if (repetido) throw new ConflictException('El egresado ya tiene registrado ese correo');
    }
    return this.prisma.$transaction(async (tx) => {
      if (dto.es_principal) {
        await tx.egresado_correo.updateMany({ where: { id_egresado }, data: { es_principal: false } });
      }
      if (dto.correo && dto.correo !== actual.correo) {
        await this.registrarMovimiento(tx, id_egresado, autor, 'correo', actual.correo, dto.correo);
      }
      return tx.egresado_correo.update({ where: { id_correo }, data: dto });
    });
  }

  async eliminarCorreo(id_egresado: number, id_correo: number, autor: UsuarioToken) {
    const actual = await this.prisma.egresado_correo.findFirst({ where: { id_correo, id_egresado } });
    if (!actual) throw new NotFoundException('Correo no encontrado para este egresado');
    await this.verificarQuedaContacto(id_egresado);

    return this.prisma.$transaction(async (tx) => {
      await tx.egresado_correo.delete({ where: { id_correo } });
      if (actual.es_principal) {
        const siguiente = await tx.egresado_correo.findFirst({ where: { id_egresado } });
        if (siguiente) {
          await tx.egresado_correo.update({
            where: { id_correo: siguiente.id_correo },
            data: { es_principal: true },
          });
        }
      }
      await this.registrarMovimiento(tx, id_egresado, autor, 'correo', actual.correo, null);
      return { mensaje: 'Correo eliminado' };
    });
  }

  async agregarTelefono(id_egresado: number, dto: TelefonoDto, autor: UsuarioToken) {
    await this.existeOFalla(id_egresado);
    const repetido = await this.prisma.egresado_telefono.findUnique({
      where: { id_egresado_telefono: { id_egresado, telefono: dto.telefono } },
    });
    if (repetido) throw new ConflictException('El egresado ya tiene registrado ese teléfono');

    const cantidad = await this.prisma.egresado_telefono.count({ where: { id_egresado } });
    return this.prisma.$transaction(async (tx) => {
      const es_principal = dto.es_principal || cantidad === 0;
      if (es_principal) {
        await tx.egresado_telefono.updateMany({ where: { id_egresado }, data: { es_principal: false } });
      }
      await this.registrarMovimiento(tx, id_egresado, autor, 'telefono', null, dto.telefono);
      return tx.egresado_telefono.create({ data: { ...dto, id_egresado, es_principal } });
    });
  }

  async actualizarTelefono(
    id_egresado: number,
    id_telefono: number,
    dto: ActualizarTelefonoDto,
    autor: UsuarioToken,
  ) {
    const actual = await this.prisma.egresado_telefono.findFirst({
      where: { id_telefono, id_egresado },
    });
    if (!actual) throw new NotFoundException('Teléfono no encontrado para este egresado');
    if (dto.es_principal === false && actual.es_principal) {
      throw new BadRequestException('Marca otro teléfono como principal en lugar de desmarcar este');
    }
    if (dto.telefono && dto.telefono !== actual.telefono) {
      const repetido = await this.prisma.egresado_telefono.findUnique({
        where: { id_egresado_telefono: { id_egresado, telefono: dto.telefono } },
      });
      if (repetido) throw new ConflictException('El egresado ya tiene registrado ese teléfono');
    }
    return this.prisma.$transaction(async (tx) => {
      if (dto.es_principal) {
        await tx.egresado_telefono.updateMany({ where: { id_egresado }, data: { es_principal: false } });
      }
      if (dto.telefono && dto.telefono !== actual.telefono) {
        await this.registrarMovimiento(tx, id_egresado, autor, 'telefono', actual.telefono, dto.telefono);
      }
      return tx.egresado_telefono.update({ where: { id_telefono }, data: dto });
    });
  }

  async eliminarTelefono(id_egresado: number, id_telefono: number, autor: UsuarioToken) {
    const actual = await this.prisma.egresado_telefono.findFirst({
      where: { id_telefono, id_egresado },
    });
    if (!actual) throw new NotFoundException('Teléfono no encontrado para este egresado');
    await this.verificarQuedaContacto(id_egresado);

    return this.prisma.$transaction(async (tx) => {
      await tx.egresado_telefono.delete({ where: { id_telefono } });
      if (actual.es_principal) {
        const siguiente = await tx.egresado_telefono.findFirst({ where: { id_egresado } });
        if (siguiente) {
          await tx.egresado_telefono.update({
            where: { id_telefono: siguiente.id_telefono },
            data: { es_principal: true },
          });
        }
      }
      await this.registrarMovimiento(tx, id_egresado, autor, 'telefono', actual.telefono, null);
      return { mensaje: 'Teléfono eliminado' };
    });
  }

  async listarSituaciones(id_egresado: number) {
    await this.existeOFalla(id_egresado);
    return this.prisma.situacion_laboral.findMany({
      where: { id_egresado },
      orderBy: [{ es_actual: 'desc' }, { fecha_inicio: 'desc' }],
    });
  }

  async agregarSituacion(id_egresado: number, dto: SituacionLaboralDto, autor: UsuarioToken) {
    await this.existeOFalla(id_egresado);
    this.validarFechas(dto.fecha_inicio, dto.fecha_termino);

    return this.prisma.$transaction(async (tx) => {
      const anterior = await tx.situacion_laboral.findFirst({
        where: { id_egresado, es_actual: true },
      });
      if (anterior) {
        await tx.situacion_laboral.update({
          where: { id_situacion: anterior.id_situacion },
          data: {
            es_actual: false,
            fecha_termino: anterior.fecha_termino ?? new Date(),
          },
        });
      }
      await this.registrarMovimiento(
        tx,
        id_egresado,
        autor,
        'situacion_laboral',
        anterior ? `${anterior.estado_laboral} ${anterior.empresa ?? ''}`.trim() : null,
        `${dto.estado_laboral} ${dto.empresa ?? ''}`.trim(),
      );
      return tx.situacion_laboral.create({
        data: { ...this.situacionAPrisma(dto), id_egresado, es_actual: true },
      });
    });
  }

  async actualizarSituacion(
    id_egresado: number,
    id_situacion: number,
    dto: ActualizarSituacionLaboralDto,
    autor: UsuarioToken,
  ) {
    const actual = await this.prisma.situacion_laboral.findFirst({
      where: { id_situacion, id_egresado },
    });
    if (!actual) throw new NotFoundException('Situación laboral no encontrada para este egresado');
    this.validarFechas(
      dto.fecha_inicio ?? actual.fecha_inicio?.toISOString(),
      dto.fecha_termino ?? actual.fecha_termino?.toISOString(),
    );

    return this.prisma.$transaction(async (tx) => {
      await this.registrarMovimiento(
        tx,
        id_egresado,
        autor,
        'situacion_laboral',
        JSON.stringify({ estado_laboral: actual.estado_laboral, empresa: actual.empresa, cargo: actual.cargo }),
        JSON.stringify(dto),
      );
      return tx.situacion_laboral.update({
        where: { id_situacion },
        data: this.situacionAPrisma(dto),
      });
    });
  }

  verificarAcceso(usuario: UsuarioToken, id_egresado: number) {
    if (usuario.rol === RolCuenta.EGRESADO && usuario.id_egresado !== id_egresado) {
      throw new ForbiddenException('Solo puedes acceder a tus propios datos');
    }
  }

  idPropio(usuario: UsuarioToken): number {
    if (!usuario.id_egresado) {
      throw new NotFoundException('Tu cuenta no está asociada a un egresado');
    }
    return usuario.id_egresado;
  }

  private async existeOFalla(id_egresado: number) {
    const egresado = await this.prisma.egresado.findUnique({ where: { id_egresado } });
    if (!egresado) throw new NotFoundException('Egresado no encontrado');
    return egresado;
  }

  private async verificarQuedaContacto(id_egresado: number) {
    const [correos, telefonos] = await Promise.all([
      this.prisma.egresado_correo.count({ where: { id_egresado } }),
      this.prisma.egresado_telefono.count({ where: { id_egresado } }),
    ]);
    if (correos + telefonos <= 1) {
      throw new BadRequestException('El egresado debe conservar al menos un medio de contacto');
    }
  }

  private registrarMovimiento(
    tx: Tx,
    id_egresado: number,
    autor: UsuarioToken | undefined,
    campo: string,
    valor_anterior: string | null,
    valor_nuevo: string | null,
  ) {
    return tx.movimiento_perfil.create({
      data: {
        id_egresado,
        id_cuenta_autor: autor?.sub,
        campo,
        valor_anterior: valor_anterior?.slice(0, 500),
        valor_nuevo: valor_nuevo?.slice(0, 500),
      },
    });
  }

  private marcarPrincipal<T extends { es_principal?: boolean }>(items: T[]): T[] {
    const indice = Math.max(0, items.findIndex((i) => i.es_principal));
    return items.map((item, i) => ({ ...item, es_principal: i === indice }));
  }

  private correoPrincipal(correos: CorreoDto[]): string {
    return (correos.find((c) => c.es_principal) ?? correos[0]).correo;
  }

  private calcularEstadoPerfil(datos: { id_especialidad?: number; anio_egreso?: number }) {
    return datos.id_especialidad && datos.anio_egreso
      ? EstadoPerfil.ACTIVO
      : EstadoPerfil.INCOMPLETO;
  }

  private validarFechas(inicio?: string, termino?: string) {
    if (inicio && termino && new Date(termino) < new Date(inicio)) {
      throw new BadRequestException('fecha_termino no puede ser anterior a fecha_inicio');
    }
  }

  private situacionAPrisma<T extends Partial<SituacionLaboralDto>>(dto: T) {
    return {
      ...dto,
      fecha_inicio: dto.fecha_inicio ? new Date(dto.fecha_inicio) : undefined,
      fecha_termino: dto.fecha_termino ? new Date(dto.fecha_termino) : undefined,
    };
  }
}
