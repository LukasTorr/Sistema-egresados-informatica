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
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { AuthService } from '../auth/auth.service';
import { UsuarioToken } from '../common/decorators/usuario-actual.decorator';
import { generarContrasenaTemporal } from '../common/utils/contrasena-temporal';
import { rangoPagina, respuestaPaginada } from '../common/utils/paginacion.dto';
import { CorreoService, DatosAccesoEgresado } from '../correo/correo.service';
import { PrismaService } from '../prisma/prisma.service';
import { UbicacionesService } from '../ubicaciones/ubicaciones.service';
import {
  ActualizarCorreoDto,
  ActualizarTelefonoDto,
  CambiarMiCorreoDto,
  CorreoDto,
  TelefonoDto,
} from './dto/contacto.dto';
import {
  ActualizarEgresadoDto,
  ActualizarMiPerfilDto,
} from './dto/actualizar-egresado.dto';
import { CrearEgresadoDto } from './dto/crear-egresado.dto';
import { AprobarLocalidadDto } from './dto/aprobar-localidad.dto';
import { FiltroMetricasEgresadosDto } from './dto/filtro-metricas-egresados.dto';
import { FiltroEgresadosDto } from './dto/filtro-egresados.dto';
import {
  ActualizarSituacionLaboralDto,
  SituacionLaboralDto,
} from './dto/situacion-laboral.dto';

const INCLUDE_DETALLE = {
  carrera: true,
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
  'sexo',
  'fecha_nacimiento',
  'id_carrera',
  'ciudad_residencia',
  'pais_residencia',
  'region_residencia',
  'localidad_pendiente_revision',
  'anio_ingreso',
  'anio_egreso',
  'anio_titulacion',
  'fecha_titulacion',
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

@Injectable()
export class EgresadosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly correo: CorreoService,
    private readonly ubicaciones: UbicacionesService,
    private readonly jwt: JwtService,
  ) {}

  private erroresFechas(datos: {
    fecha_nacimiento?: string;
    fecha_titulacion?: string;
    anio_titulacion?: number | null;
  }): string[] {
    const errores: string[] = [];
    if (datos.fecha_nacimiento && datos.fecha_nacimiento > new Date().toISOString().slice(0, 10)) {
      errores.push('fecha_nacimiento no puede ser futura');
    }
    if (datos.fecha_titulacion && Number(datos.fecha_titulacion.slice(0, 4)) !== datos.anio_titulacion) {
      errores.push('fecha_titulacion debe corresponder al anio_titulacion');
    }
    return errores;
  }

  /** Valida la ubicación contra el catálogo y devuelve los valores a guardar. */
  private resolverUbicacion(
    datos: { pais_residencia?: string; region_residencia?: string | null; ciudad_residencia?: string; localidad_otra?: boolean },
    actual?: { pais_residencia: string | null; region_residencia?: string | null },
  ) {
    const pais = (datos.pais_residencia ?? actual?.pais_residencia ?? undefined)?.toUpperCase();
    if (pais && !this.ubicaciones.paisValido(pais)) {
      throw new BadRequestException('El país de residencia no es válido');
    }
    const region = datos.region_residencia !== undefined
      ? datos.region_residencia
      : pais === actual?.pais_residencia ? actual?.region_residencia : null;
    if (region && (!pais || !this.ubicaciones.regionValida(pais, region))) {
      throw new BadRequestException('La región no corresponde al país seleccionado');
    }
    const resultado: {
      pais_residencia?: string; region_residencia?: string | null;
      ciudad_residencia?: string; localidad_pendiente_revision?: boolean;
    } = {};
    if (datos.pais_residencia !== undefined) resultado.pais_residencia = pais;
    if (datos.region_residencia !== undefined) resultado.region_residencia = region || null;
    if (datos.ciudad_residencia === undefined) return resultado;
    if (!datos.ciudad_residencia) {
      return { ...resultado, ciudad_residencia: datos.ciudad_residencia, localidad_pendiente_revision: false };
    }
    if (!pais) throw new BadRequestException('Selecciona el país de residencia antes de la ciudad');
    if (datos.localidad_otra) {
      return { ...resultado, ciudad_residencia: datos.ciudad_residencia, localidad_pendiente_revision: true };
    }
    const ciudad = this.ubicaciones.ciudadValida(pais, datos.ciudad_residencia, region);
    if (!ciudad) {
      throw new BadRequestException(
        `La ciudad "${datos.ciudad_residencia}" no está en el catálogo de la ubicación seleccionada; elige "Otra localidad" si no aparece`,
      );
    }
    return { ...resultado, ciudad_residencia: ciudad, localidad_pendiente_revision: false };
  }

  // HU-01: registrar
  async validarRegistro(dto: CrearEgresadoDto, tx: Tx = this.prisma): Promise<string[]> {
    const errores: string[] = this.erroresFechas(dto);
    try {
      this.resolverUbicacion(dto);
    } catch (error) {
      if (!(error instanceof BadRequestException)) throw error;
      errores.push(error.message);
    }
    if (!dto.correos?.length && !dto.telefonos?.length) {
      errores.push('Debe indicar al menos un correo o un teléfono de contacto');
    }
    if (dto.anio_ingreso && dto.anio_egreso && dto.anio_egreso < dto.anio_ingreso) {
      errores.push('anio_egreso no puede ser anterior a anio_ingreso');
    }
    if (dto.anio_ingreso && dto.anio_titulacion && dto.anio_titulacion < dto.anio_ingreso) {
      errores.push('anio_titulacion no puede ser anterior a anio_ingreso');
    }
    if (await tx.egresado.findUnique({ where: { rut: dto.rut } })) {
      errores.push(`Ya existe un egresado con RUT ${dto.rut}`);
    }
    if (
      dto.id_carrera &&
      !(await tx.carrera.findUnique({ where: { id_carrera: dto.id_carrera } }))
    ) {
      errores.push(`La carrera ${dto.id_carrera} no existe`);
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
    const { correos = [], telefonos = [], situacion_laboral, localidad_otra, fecha_nacimiento, fecha_titulacion, ...datosBase } = dto;
    const datos = {
      ...datosBase,
      ...this.resolverUbicacion(dto),
      fecha_nacimiento: fecha_nacimiento ? new Date(`${fecha_nacimiento}T00:00:00.000Z`) : undefined,
      fecha_titulacion: fecha_titulacion ? new Date(`${fecha_titulacion}T00:00:00.000Z`) : undefined,
    };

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
      filtro.anio_titulacion_desde || filtro.anio_titulacion_hasta
        ? { gte: filtro.anio_titulacion_desde, lte: filtro.anio_titulacion_hasta }
        : undefined;
    const where: Prisma.egresadoWhereInput = {
      id_carrera: filtro.id_carrera,
      anio_titulacion: filtro.anio_titulacion ?? rango,
      estado_perfil: filtro.estado_perfil,
      localidad_pendiente_revision: filtro.localidad_pendiente_revision,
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
          carrera: true,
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
      filtro.anio_titulacion_desde !== undefined &&
      filtro.anio_titulacion_hasta !== undefined &&
      filtro.anio_titulacion_desde > filtro.anio_titulacion_hasta
    ) {
      throw new BadRequestException('anio_titulacion_desde no puede ser mayor que anio_titulacion_hasta');
    }

    const rangoAnioTitulacion = {
      ...(filtro.anio_titulacion_desde !== undefined ? { gte: filtro.anio_titulacion_desde } : {}),
      ...(filtro.anio_titulacion_hasta !== undefined ? { lte: filtro.anio_titulacion_hasta } : {}),
    };
    const whereCohorte: Prisma.egresadoWhereInput =
      Object.keys(rangoAnioTitulacion).length > 0 ? { anio_titulacion: rangoAnioTitulacion } : {};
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

    const [gruposCarrera, gruposAnio, gruposCiudad] = await Promise.all([
      this.prisma.egresado.groupBy({
        by: ['id_carrera'],
        _count: { _all: true },
        where: whereCohorte,
      }),
      this.prisma.egresado.groupBy({
        by: ['anio_titulacion'],
        _count: { _all: true },
        where: whereCohorte,
      }),
      this.prisma.egresado.groupBy({
        by: ['ciudad_residencia'],
        _count: { _all: true },
        where: whereCohorte,
      }),
    ]);

    const idsCarrera = gruposCarrera
      .map((grupo) => grupo.id_carrera)
      .filter((id): id is number => id !== null);
    const carreras = await this.prisma.carrera.findMany({
      where: { id_carrera: { in: idsCarrera } },
      select: { id_carrera: true, nombre: true },
    });
    const nombresCarrera = new Map(carreras.map((e) => [e.id_carrera, e.nombre]));
    const porCarrera = gruposCarrera
      .map((grupo) => ({
        carrera: grupo.id_carrera
          ? nombresCarrera.get(grupo.id_carrera) ?? 'Sin carrera'
          : 'Sin carrera',
        cantidad: grupo._count._all,
      }))
      .sort((a, b) => b.cantidad - a.cantidad || a.carrera.localeCompare(b.carrera));

    const porAnioTitulacion = gruposAnio
      .map((grupo) => ({
        anio_titulacion: grupo.anio_titulacion,
        etiqueta: grupo.anio_titulacion === null ? 'Sin especificar' : String(grupo.anio_titulacion),
        cantidad: grupo._count._all,
      }))
      .sort((a, b) => {
        if (a.anio_titulacion === null) return b.anio_titulacion === null ? 0 : 1;
        if (b.anio_titulacion === null) return -1;
        return a.anio_titulacion - b.anio_titulacion;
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
                Object.keys(rangoAnioTitulacion).length > 0
                  ? { egresado: { is: { anio_titulacion: rangoAnioTitulacion } } }
                  : {},
            },
          },
        },
        sesiones: {
          select: {
            asistencias: {
              where: {
                asistio: true,
                ...(Object.keys(rangoAnioTitulacion).length
                  ? { egresado: { is: { anio_titulacion: rangoAnioTitulacion } } }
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
                    Object.keys(rangoAnioTitulacion).length > 0
                      ? { egresado: { is: { anio_titulacion: rangoAnioTitulacion } } }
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
        por_carrera: porCarrera,
        por_anio_titulacion: porAnioTitulacion,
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
      ultima_actualizacion_situacion_laboral: movimientoSituacion?.fecha ?? (situacionActual ? egresado.fecha_creacion : null),
    };
  }

  async actualizarMiPerfil(usuario: UsuarioToken, dto: ActualizarMiPerfilDto) {
    const id_egresado = this.idPropio(usuario);
    return this.actualizar(id_egresado, dto, usuario);
  }

  async cambiarMiCorreo(usuario: UsuarioToken, dto: CambiarMiCorreoDto) {
    const id = this.idPropio(usuario);
    const cuenta = await this.prisma.cuenta.findUnique({ where: { id_cuenta: usuario.sub } });
    if (!cuenta || !cuenta.activo || !(await bcrypt.compare(dto.contrasena_actual, cuenta.contrasena_hash))) {
      throw new BadRequestException('La contraseña actual no es correcta');
    }

    await this.transaccionCorreo(async (tx) => {
      const egresado = await tx.egresado.findUnique({ where: { id_egresado: id }, select: { id_cuenta: true } });
      const cuentaActual = await tx.cuenta.findUnique({ where: { id_cuenta: usuario.sub } });
      if (!egresado || egresado.id_cuenta !== usuario.sub || !cuentaActual?.activo) {
        throw new ForbiddenException('La cuenta no corresponde al egresado');
      }
      if (cuentaActual.contrasena_hash !== cuenta.contrasena_hash) {
        throw new ConflictException('La contraseña cambió; vuelve a intentarlo');
      }
      await this.guardarCorreoUnico(tx, id, dto.correo, usuario);
    });

    const payload: UsuarioToken = {
      sub: usuario.sub, correo: dto.correo, rol: usuario.rol, id_egresado: id,
      ...(usuario.temporal ? { temporal: true } : {}),
    };
    return { correo: dto.correo, access_token: await this.jwt.signAsync(payload) };
  }

  async historial(id_egresado: number) {
    await this.existeOFalla(id_egresado);
    return this.prisma.movimiento_perfil.findMany({
      where: { id_egresado },
      include: { autor: { select: { id_cuenta: true, correo: true, rol: true } } },
      orderBy: { fecha: 'desc' },
    });
  }

  async aprobarLocalidad(id_egresado: number, localidad: AprobarLocalidadDto, autor: UsuarioToken) {
    return this.prisma.$transaction(async (tx) => {
      const resultado = await tx.egresado.updateMany({
        where: { id_egresado, localidad_pendiente_revision: true, ...localidad },
        data: { localidad_pendiente_revision: false },
      });
      if (!resultado.count) {
        throw new BadRequestException('La localidad cambió o ya no está pendiente; actualiza la ficha');
      }
      await tx.movimiento_perfil.create({
        data: {
          id_egresado,
          id_cuenta_autor: autor.sub,
          campo: 'localidad_pendiente_revision',
          valor_anterior: 'true',
          valor_nuevo: 'false',
        },
      });
      return tx.egresado.findUniqueOrThrow({ where: { id_egresado }, include: INCLUDE_DETALLE });
    });
  }

  // HU-02: actualizar
  async actualizar(
    id_egresado: number,
    dto: ActualizarEgresadoDto | ActualizarMiPerfilDto,
    autor: UsuarioToken,
  ) {
    const actual = await this.existeOFalla(id_egresado);
    const { fecha_nacimiento, fecha_titulacion, ...resto } = dto as ActualizarEgresadoDto;
    const datos: Omit<ActualizarEgresadoDto, 'fecha_nacimiento' | 'fecha_titulacion'> & {
      fecha_nacimiento?: Date;
      fecha_titulacion?: Date;
      localidad_pendiente_revision?: boolean;
    } = {
      ...resto,
      fecha_nacimiento: fecha_nacimiento ? new Date(`${fecha_nacimiento}T00:00:00.000Z`) : undefined,
      fecha_titulacion: fecha_titulacion ? new Date(`${fecha_titulacion}T00:00:00.000Z`) : undefined,
      ...this.resolverUbicacion(dto as ActualizarEgresadoDto, actual),
    };
    const cambioPais = datos.pais_residencia !== undefined && datos.pais_residencia !== actual.pais_residencia;
    if (cambioPais && dto.region_residencia === undefined) datos.region_residencia = null;
    const cambioRegion = datos.region_residencia !== undefined && datos.region_residencia !== actual.region_residencia;
    if ((cambioPais || cambioRegion) && dto.ciudad_residencia === undefined) {
      Object.assign(datos, { ciudad_residencia: null, localidad_pendiente_revision: false });
    }
    if (datos.rut && datos.rut !== actual.rut) {
      if (await this.prisma.egresado.findUnique({ where: { rut: datos.rut } })) {
        throw new ConflictException(`Ya existe un egresado con RUT ${datos.rut}`);
      }
    }
    if (
      datos.id_carrera &&
      !(await this.prisma.carrera.findUnique({
        where: { id_carrera: datos.id_carrera },
      }))
    ) {
      throw new BadRequestException(`La carrera ${datos.id_carrera} no existe`);
    }
    const ingreso = datos.anio_ingreso ?? actual.anio_ingreso;
    const egreso = datos.anio_egreso ?? actual.anio_egreso;
    if (ingreso && egreso && egreso < ingreso) {
      throw new BadRequestException('anio_egreso no puede ser anterior a anio_ingreso');
    }
    const titulacion = datos.anio_titulacion ?? actual.anio_titulacion;
    if (ingreso && titulacion && titulacion < ingreso) {
      throw new BadRequestException('anio_titulacion no puede ser anterior a anio_ingreso');
    }
    const erroresFechas = this.erroresFechas({
      fecha_nacimiento,
      fecha_titulacion: fecha_titulacion ?? actual.fecha_titulacion?.toISOString().slice(0, 10),
      anio_titulacion: titulacion,
    });
    if (erroresFechas.length) throw new BadRequestException(erroresFechas);

    const cambios = CAMPOS_AUDITADOS.filter(
      (campo) => {
        const nuevo = datos[campo];
        const anterior = actual[campo];
        return nuevo !== undefined && (nuevo instanceof Date && anterior instanceof Date
          ? nuevo.getTime() !== anterior.getTime()
          : nuevo !== anterior);
      },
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
    return this.transaccionCorreo(async (tx) => {
      if (await tx.egresado_correo.findFirst({ where: { id_egresado } })) {
        throw new ConflictException('El egresado ya tiene un correo; modifica el existente');
      }
      return this.guardarCorreoUnico(tx, id_egresado, dto.correo, autor, dto.tipo);
    });
  }

  async actualizarCorreo(
    id_egresado: number,
    id_correo: number,
    dto: ActualizarCorreoDto,
    autor: UsuarioToken,
  ) {
    if (dto.es_principal === false) throw new BadRequestException('El único correo debe ser principal');
    return this.transaccionCorreo(async (tx) => {
      const actual = await tx.egresado_correo.findFirst({ where: { id_correo, id_egresado } });
      if (!actual) throw new NotFoundException('Correo no encontrado para este egresado');
      return this.guardarCorreoUnico(tx, id_egresado, dto.correo ?? actual.correo, autor, dto.tipo);
    });
  }

  async eliminarCorreo(id_egresado: number, id_correo: number, autor: UsuarioToken) {
    return this.transaccionCorreo(async (tx) => {
      const actual = await tx.egresado_correo.findFirst({ where: { id_correo, id_egresado } });
      if (!actual) throw new NotFoundException('Correo no encontrado para este egresado');
      const egresado = await tx.egresado.findUnique({ where: { id_egresado }, include: { telefonos: true } });
      if (!egresado) throw new NotFoundException('Egresado no encontrado');
      if (egresado.id_cuenta) throw new BadRequestException('Una cuenta debe conservar su correo; modifícalo en lugar de eliminarlo');
      if (!egresado.telefonos.length) throw new BadRequestException('El egresado debe conservar al menos un medio de contacto');
      await tx.egresado_correo.delete({ where: { id_correo } });
      await this.registrarMovimiento(tx, id_egresado, autor, 'correo', actual.correo, null);
      return { mensaje: 'Correo eliminado' };
    });
  }

  private async transaccionCorreo<T>(accion: (tx: Tx) => Promise<T>): Promise<T> {
    try {
      return await this.prisma.$transaction(accion, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && (error.code === 'P2002' || error.code === 'P2034')) {
        throw new ConflictException('El correo ya está en uso o hubo un cambio simultáneo; revisa los datos e inténtalo de nuevo');
      }
      throw error;
    }
  }

  private async guardarCorreoUnico(tx: Tx, id: number, correo: string, autor: UsuarioToken, tipo?: CorreoDto['tipo']) {
    const egresado = await tx.egresado.findUnique({
      where: { id_egresado: id },
      include: { cuenta: true, correos: true },
    });
    if (!egresado) throw new NotFoundException('Egresado no encontrado');
    if (egresado.correos.length > 1) throw new ConflictException('El egresado tiene más de un correo; corrige sus datos antes de continuar');
    if (egresado.cuenta && egresado.cuenta.correo !== correo) {
      const existente = await tx.cuenta.findUnique({ where: { correo } });
      if (existente && existente.id_cuenta !== egresado.cuenta.id_cuenta) {
        throw new ConflictException('Ya existe una cuenta con ese correo');
      }
      await tx.cuenta.update({
        where: { id_cuenta: egresado.cuenta.id_cuenta },
        data: { correo, fecha_verificacion: null },
      });
      await tx.codigo_recuperacion.updateMany({
        where: { id_cuenta: egresado.cuenta.id_cuenta, fecha_uso: null },
        data: { fecha_uso: new Date() },
      });
    }
    const anterior = egresado.correos[0];
    if (anterior?.correo !== correo) {
      await this.registrarMovimiento(tx, id, autor, 'correo', anterior?.correo ?? null, correo);
    }
    return anterior
      ? tx.egresado_correo.update({ where: { id_correo: anterior.id_correo }, data: { correo, tipo, es_principal: true } })
      : tx.egresado_correo.create({ data: { id_egresado: id, correo, tipo, es_principal: true } });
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

  private calcularEstadoPerfil(datos: { id_carrera?: number; anio_titulacion?: number }) {
    return datos.id_carrera && datos.anio_titulacion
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
