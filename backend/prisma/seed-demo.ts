import {
  EstadoLaboral,
  EstadoPerfil,
  ModalidadEncuesta,
  Prisma,
  PrismaClient,
  RangoSueldo,
  RolCuenta,
  TipoActividad,
  TipoCorreo,
  TipoPregunta,
  TipoTelefono,
} from '@prisma/client';
import { cargarEntorno, ES_PRODUCCION } from '../src/config/entorno';

cargarEntorno();
if (ES_PRODUCCION) {
  throw new Error('seed-demo carga datos de prueba: no se ejecuta con NODE_ENV=production');
}
const prisma = new PrismaClient();
const CANTIDAD_EGRESADOS = 96;
const CODIGOS_ACTIVIDAD = Array.from({ length: 20 }, (_, i) => `D${String(i + 1).padStart(5, '0')}`);
const MARCA_EGRESADO = 'seed-demo';
const VALOR_MARCA_EGRESADO = 'v1';
const MARCA_ACTIVIDAD = 'DEMO · ';

const ESPECIALIDADES = [
  'Ingeniería Civil en Computación e Informática',
  'Ingeniería en Ciencia de Datos',
  'Ingeniería en Computación e Informática (Demo)',
];

const CIUDADES = [
  'Arica',
  'Iquique',
  'Antofagasta',
  'Calama',
  'Copiapó',
  'La Serena',
  'Valparaíso',
  'Santiago',
  'Rancagua',
  'Concepción',
  'Temuco',
  'Puerto Montt',
];

const NOMBRES = [
  'Camila', 'Diego', 'Valentina', 'Matías', 'Francisca', 'Benjamín', 'Antonia', 'Joaquín',
  'Catalina', 'Tomás', 'Daniela', 'Vicente', 'Fernanda', 'Sebastián', 'Constanza', 'Nicolás',
];
const APELLIDOS = [
  'González', 'Muñoz', 'Rojas', 'Díaz', 'Pérez', 'Soto', 'Contreras', 'Silva',
  'Martínez', 'Sepúlveda', 'Morales', 'Rodríguez', 'López', 'Fuentes', 'Hernández', 'Torres',
];

const TIPOS_ACTIVIDAD: TipoActividad[] = [
  TipoActividad.ENCUENTRO_EGRESADOS,
  TipoActividad.CHARLA,
  TipoActividad.TALLER,
  TipoActividad.SEMINARIO,
  TipoActividad.FERIA_LABORAL,
  TipoActividad.OTRO,
];

const ESTADOS_LABORALES = Object.values(EstadoLaboral);
const RANGOS_SUELDO = [
  RangoSueldo.MENOS_500K,
  RangoSueldo.ENTRE_500K_1M,
  RangoSueldo.ENTRE_1M_1_5M,
  RangoSueldo.ENTRE_1_5M_2M,
  RangoSueldo.ENTRE_2M_3M,
  RangoSueldo.MAS_3M,
  RangoSueldo.NO_INFORMA,
];

const ACTIVIDADES = [
  'Encuentro de egresados',
  'Charla de trayectorias profesionales',
  'Taller de desarrollo de software',
  'Seminario de inteligencia artificial',
  'Feria laboral tecnológica',
  'Conversatorio con titulados',
  'Taller de ciberseguridad',
  'Charla de ciencia de datos',
  'Seminario de transformación digital',
  'Encuentro de mentorías',
  'Taller de empleabilidad',
  'Feria de prácticas profesionales',
  'Charla de emprendimiento tecnológico',
  'Seminario de computación en la nube',
  'Taller de entrevista laboral',
  'Encuentro de generaciones ICCI',
  'Charla de innovación regional',
  'Seminario de ética y tecnología',
  'Taller de portafolio profesional',
  'Encuentro de networking tecnológico',
];

function rutDemo(indice: number): string {
  const cuerpo = 28_000_000 + indice;
  let suma = 0;
  let factor = 2;
  for (let n = cuerpo; n > 0; n = Math.floor(n / 10)) {
    suma += (n % 10) * factor;
    factor = factor === 7 ? 2 : factor + 1;
  }
  const digito = 11 - (suma % 11);
  const verificador = digito === 11 ? '0' : digito === 10 ? 'K' : String(digito);
  return `${cuerpo}-${verificador}`;
}

function fechaConMeses(offset: number, dia: number, hora: number): Date {
  const ahora = new Date();
  return new Date(ahora.getFullYear(), ahora.getMonth() + offset, dia, hora, 0, 0, 0);
}

function estadoLaboral(indice: number): EstadoLaboral {
  return ESTADOS_LABORALES[indice % ESTADOS_LABORALES.length];
}

function rangoSueldo(indice: number): RangoSueldo | null {
  if (indice % 9 === 0) return null;
  return RANGOS_SUELDO[indice % RANGOS_SUELDO.length];
}

async function obtenerEspecialidades(): Promise<number[]> {
  for (const nombre of ESPECIALIDADES) {
    await prisma.especialidad.upsert({
      where: { nombre },
      update: {},
      create: { nombre },
    });
  }
  const especialidades = await prisma.especialidad.findMany({
    where: { nombre: { in: ESPECIALIDADES } },
    orderBy: { id_especialidad: 'asc' },
    select: { id_especialidad: true },
  });
  if (!especialidades.length) throw new Error('No fue posible obtener especialidades para el seed demo.');
  return especialidades.map((especialidad) => especialidad.id_especialidad);
}

async function comprobarRutDemoSeguro(ruts: string[]): Promise<void> {
  const existentes = await prisma.egresado.findMany({
    where: { rut: { in: ruts } },
    select: { id_egresado: true, rut: true },
  });
  if (!existentes.length) return;

  const marcados = await prisma.movimiento_perfil.findMany({
    where: {
      id_egresado: { in: existentes.map((egresado) => egresado.id_egresado) },
      campo: MARCA_EGRESADO,
      valor_nuevo: VALOR_MARCA_EGRESADO,
    },
    select: { id_egresado: true },
    distinct: ['id_egresado'],
  });
  const idsMarcados = new Set(marcados.map((movimiento) => movimiento.id_egresado));
  const colisiones = existentes.filter((egresado) => !idsMarcados.has(egresado.id_egresado));
  if (colisiones.length) {
    throw new Error(
      `No se puede ejecutar el seed demo: los RUT reservados ya pertenecen a registros no demo (${colisiones
        .map((egresado) => egresado.rut)
        .join(', ')}). No se modificó ninguno de esos registros.`,
    );
  }
}

async function crearEgresados(especialidades: number[]): Promise<number[]> {
  const ruts = Array.from({ length: CANTIDAD_EGRESADOS }, (_, i) => rutDemo(i + 1));
  await comprobarRutDemoSeguro(ruts);

  const ids: number[] = [];
  for (let i = 0; i < CANTIDAD_EGRESADOS; i++) {
    const indice = i + 1;
    const rut = ruts[i];
    const anio_egreso = indice % 17 === 0 ? null : 2004 + ((indice * 7) % 23);
    const id_especialidad =
      indice % 19 === 0 ? null : especialidades[(indice - 1) % especialidades.length];
    const estado_perfil =
      !anio_egreso || !id_especialidad
        ? EstadoPerfil.INCOMPLETO
        : indice % 23 === 0
          ? EstadoPerfil.INACTIVO
          : EstadoPerfil.ACTIVO;
    const datos = {
      nombres: NOMBRES[(indice * 3) % NOMBRES.length],
      apellido_paterno: APELLIDOS[(indice * 5) % APELLIDOS.length],
      apellido_materno: APELLIDOS[(indice * 11 + 3) % APELLIDOS.length],
      id_especialidad,
      ciudad_residencia: indice % 14 === 0 ? null : CIUDADES[(indice * 5) % CIUDADES.length],
      anio_ingreso: anio_egreso ? anio_egreso - 5 - (indice % 3) : null,
      anio_egreso,
      estado_perfil,
    };

    const egresado = await prisma.$transaction(async (tx) => {
      const registro = await tx.egresado.upsert({
        where: { rut },
        update: datos,
        create: { rut, ...datos },
        select: { id_egresado: true },
      });
      const marca = await tx.movimiento_perfil.findFirst({
        where: {
          id_egresado: registro.id_egresado,
          campo: MARCA_EGRESADO,
          valor_nuevo: VALOR_MARCA_EGRESADO,
        },
        select: { id_movimiento: true },
      });
      if (!marca) {
        await tx.movimiento_perfil.create({
          data: {
            id_egresado: registro.id_egresado,
            campo: MARCA_EGRESADO,
            valor_nuevo: VALOR_MARCA_EGRESADO,
          },
        });
      }
      return registro;
    });
    ids.push(egresado.id_egresado);

    const correo = `egresado.demo.${String(indice).padStart(3, '0')}@example.test`;
    const telefono = `+569${String(10_000_000 + indice).slice(-8)}`;
    await prisma.egresado_correo.deleteMany({ where: { id_egresado: egresado.id_egresado, correo } });
    await prisma.egresado_telefono.deleteMany({ where: { id_egresado: egresado.id_egresado, telefono } });
    await prisma.egresado_correo.create({
      data: { id_egresado: egresado.id_egresado, correo, tipo: TipoCorreo.PERSONAL, es_principal: true },
    });
    await prisma.egresado_telefono.create({
      data: { id_egresado: egresado.id_egresado, telefono, tipo: TipoTelefono.MOVIL, es_principal: true },
    });

    await prisma.situacion_laboral.deleteMany({
      where: { id_egresado: egresado.id_egresado, empresa: { startsWith: 'DEMO:' } },
    });
    if (indice % 13 !== 0) {
      const estado = estadoLaboral(indice);
      if (indice % 4 === 0) {
        const inicioAnterior = new Date(2018 + (indice % 6), (indice * 2) % 12, 1);
        const terminoAnterior = new Date(inicioAnterior.getFullYear() + 1, inicioAnterior.getMonth(), 1);
        await prisma.situacion_laboral.create({
          data: {
            id_egresado: egresado.id_egresado,
            estado_laboral: EstadoLaboral.EMPLEADO,
            empresa: `DEMO: Empresa tecnológica ${((indice - 1) % 8) + 1}`,
            cargo: 'Desarrollador/a de software',
            rango_sueldo: RangoSueldo.ENTRE_500K_1M,
            fecha_inicio: inicioAnterior,
            fecha_termino: terminoAnterior,
            es_actual: false,
          },
        });
      }

      const inicioActual = fechaConMeses(-Math.min(96, 4 + (indice * 7) % 90), 1 + (indice % 27), 12);
      const esLaboralActiva = estado === EstadoLaboral.EMPLEADO || estado === EstadoLaboral.INDEPENDIENTE;
      const sueldo = esLaboralActiva ? rangoSueldo(indice) : indice % 5 === 0 ? RangoSueldo.NO_INFORMA : null;
      await prisma.situacion_laboral.create({
        data: {
          id_egresado: egresado.id_egresado,
          estado_laboral: estado,
          empresa: `DEMO: ${esLaboralActiva ? `Organización ${((indice - 1) % 12) + 1}` : 'Sin organización'}`,
          cargo: esLaboralActiva ? ['Analista', 'Desarrollador/a', 'Ingeniero/a de datos', 'Consultor/a'][indice % 4] : 'No aplica',
          rango_sueldo: sueldo,
          fecha_inicio: inicioActual,
          es_actual: true,
        },
      });
    }
  }
  return ids;
}

async function actividadesConCodigosDemo() {
  const existentes = await prisma.sesion_actividad.findMany({
    where: { codigo_asistencia: { in: CODIGOS_ACTIVIDAD } },
    include: { actividad: { select: { id_actividad: true, nombre: true } } },
  });
  const ajenas = existentes.filter(
    (sesion) => !sesion.actividad.nombre.startsWith(MARCA_ACTIVIDAD),
  );
  if (ajenas.length) {
    throw new Error(
      `No se pueden reservar códigos de asistencia demo: ya están usados por actividades no demo (${ajenas
        .map((sesion) => sesion.codigo_asistencia)
        .join(', ')}).`,
    );
  }
  return existentes;
}

async function comprobarCodigosActividadSeguro(): Promise<void> {
  await actividadesConCodigosDemo();
}

async function limpiarActividadesDemo(): Promise<void> {
  const existentes = await actividadesConCodigosDemo();
  if (existentes.length) {
    const idsActividad = [...new Set(existentes.map((sesion) => sesion.id_actividad))];
    await prisma.encuesta.deleteMany({
      where: {
        id_actividad: { in: idsActividad },
        titulo: { startsWith: `${MARCA_ACTIVIDAD}Encuesta` },
      },
    });
    await prisma.actividad.deleteMany({
      where: { id_actividad: { in: idsActividad } },
    });
  }
}

async function crearActividadesYEncuestas(id_autor: number, ids_egresados: number[]): Promise<{
  actividades: number;
  asistencias: number;
  asistentes: number;
  informes: number;
  encuestas: number;
  respuestas: number;
}> {
  const desplazamientos = [
    -30, -24, -18, -12, -11, -10, -9, -8, -7, -6,
    -5, -4, -3, -2, -1, 0, 0, 0, 1, 2,
  ];
  let totalAsistencias = 0;
  let totalAsistentes = 0;
  let totalInformes = 0;
  let totalEncuestas = 0;
  let totalRespuestas = 0;

  for (let i = 0; i < desplazamientos.length; i++) {
    const actividadIndice = i + 1;
    const tipo = TIPOS_ACTIVIDAD[i % TIPOS_ACTIVIDAD.length];
    const fecha_inicio =
      desplazamientos[i] === 0
        ? new Date(Date.now() - (i + 2) * 24 * 60 * 60 * 1000)
        : fechaConMeses(desplazamientos[i], 4 + ((i * 3) % 23), 18);
    const fecha_termino = new Date(fecha_inicio.getTime() + 3 * 60 * 60 * 1000);
    const codigo_asistencia = CODIGOS_ACTIVIDAD[i];
    const actividad = await prisma.actividad.create({
      data: {
        id_cuenta_autor: id_autor,
        nombre: `${MARCA_ACTIVIDAD}Actividad ${String(actividadIndice).padStart(2, '0')} · ${ACTIVIDADES[i]}`,
        objetivo: `Actividad demostrativa de tipo ${tipo} para explorar participación, asistencia y vínculo con egresados.`,
        descripcion: `Registro de demostración con cohortes diversas. Código: ${codigo_asistencia}.`,
        tipo,
        lugar: ['Auditorio DICI, Campus Saucache', 'Laboratorio de Computación', 'Modalidad híbrida'][i % 3],
        fecha_inicio,
        fecha_termino,
        cupo: i % 4 === 0 ? null : 80 + (i % 4) * 10,
        sesiones: {
          create: {
            titulo: 'Sesión 1',
            fecha_inicio,
            fecha_termino,
            lugar: ['Auditorio DICI, Campus Saucache', 'Laboratorio de Computación', 'Modalidad híbrida'][i % 3],
            codigo_asistencia,
          },
        },
      },
      include: { sesiones: true },
    });

    const esFutura = fecha_inicio > new Date();
    const inscritos: { id_egresado: number; asistio: boolean }[] = [];
    if (!esFutura) {
      for (let j = 0; j < ids_egresados.length; j++) {
        const probabilidadInscripcion = 38 + (i % 4) * 10;
        if ((j * 7 + i * 11) % 100 >= probabilidadInscripcion) continue;
        inscritos.push({
          id_egresado: ids_egresados[j],
          asistio: (j * 5 + i * 13) % 100 < 52 + (i % 3) * 12,
        });
      }
      if (inscritos.length) {
        await prisma.inscripcion_actividad.createMany({
          data: inscritos.map(({ id_egresado }) => ({ id_actividad: actividad.id_actividad, id_egresado })),
        });
        await prisma.asistencia_actividad.createMany({
          data: inscritos.map(({ id_egresado, asistio }) => ({
            id_sesion: actividad.sesiones[0].id_sesion,
            id_egresado,
            asistio,
          })),
        });
      }
    }
    const asistentes = inscritos.filter((inscrito) => inscrito.asistio);
    totalAsistencias += inscritos.length;
    totalAsistentes += asistentes.length;

    if (!esFutura) {
      const porcentaje = inscritos.length ? (asistentes.length / inscritos.length) * 100 : 0;
      await prisma.informe_cierre.create({
        data: {
          id_actividad: actividad.id_actividad,
          id_cuenta_autor: id_autor,
          objetivo: actividad.objetivo,
          flujo: 'Convocatoria, inscripción, ejecución de la actividad y registro de asistencia.',
          resultados: `Participaron ${asistentes.length} personas de ${inscritos.length} inscritas.`,
          observaciones: 'Datos ficticios de demostración; no corresponden a una actividad real.',
          total_inscritos: inscritos.length,
          total_asistentes: asistentes.length,
          porcentaje_asistencia: new Prisma.Decimal(porcentaje.toFixed(2)),
        },
      });
      totalInformes++;
    }

    if (!esFutura && i % 2 === 0) {
      const encuesta = await prisma.encuesta.create({
        data: {
          id_actividad: actividad.id_actividad,
          id_cuenta_autor: id_autor,
          titulo: `${MARCA_ACTIVIDAD}Encuesta de evaluación ${String(actividadIndice).padStart(2, '0')}`,
          descripcion: 'Encuesta ficticia para demostración de resultados agregados.',
          modalidad: ModalidadEncuesta.PLATAFORMA,
          activa: true,
          preguntas: {
            create: [
              {
                orden: 1,
                enunciado: '¿Qué tan útil fue la actividad para tu desarrollo profesional?',
                tipo: TipoPregunta.ESCALA,
              },
              {
                orden: 2,
                enunciado: '¿Recomendarías esta actividad a otros egresados?',
                tipo: TipoPregunta.SI_NO,
              },
              {
                orden: 3,
                enunciado: '¿Qué tema te gustaría profundizar en otra actividad?',
                tipo: TipoPregunta.TEXTO,
              },
              {
                orden: 4,
                enunciado: '¿Cómo evalúas la organización?',
                tipo: TipoPregunta.OPCION_MULTIPLE,
                opciones: ['Excelente', 'Adecuada', 'Mejorable'],
              },
            ],
          },
        },
        include: { preguntas: { orderBy: { orden: 'asc' } } },
      });
      totalEncuestas++;

      for (const asistente of asistentes) {
        const indiceEgresado = ids_egresados.indexOf(asistente.id_egresado);
        if ((indiceEgresado * 3 + i * 7) % 100 >= 68) continue;
        await prisma.respuesta_encuesta.create({
          data: {
            id_encuesta: encuesta.id_encuesta,
            id_egresado: asistente.id_egresado,
            detalle: {
              create: encuesta.preguntas.map((pregunta) => {
                let valor: string;
                switch (pregunta.tipo) {
                  case TipoPregunta.ESCALA:
                    valor = String(((indiceEgresado + i) % 5) + 1);
                    break;
                  case TipoPregunta.SI_NO:
                    valor = (indiceEgresado + i) % 4 === 0 ? 'NO' : 'SI';
                    break;
                  case TipoPregunta.OPCION_MULTIPLE:
                    valor = ['Excelente', 'Adecuada', 'Mejorable'][(indiceEgresado + i) % 3];
                    break;
                  case TipoPregunta.TEXTO:
                    valor = [
                      'Profundizar en inteligencia artificial aplicada.',
                      'Más talleres prácticos de desarrollo y despliegue.',
                      'Conversar sobre emprendimiento y gestión de proyectos.',
                      'Revisar herramientas actuales de ciberseguridad.',
                    ][(indiceEgresado + i) % 4];
                    break;
                }
                return { id_pregunta: pregunta.id_pregunta, valor };
              }),
            },
          },
        });
        totalRespuestas++;
      }
    }
  }
  return {
    actividades: desplazamientos.length,
    asistencias: totalAsistencias,
    asistentes: totalAsistentes,
    informes: totalInformes,
    encuestas: totalEncuestas,
    respuestas: totalRespuestas,
  };
}

async function main(): Promise<void> {
  const autor = await prisma.cuenta.findFirst({
    where: { rol: RolCuenta.ADMINISTRADOR, activo: true },
    select: { id_cuenta: true },
  });
  if (!autor) {
    throw new Error('No se encontró una cuenta ADMINISTRADOR activa. Ejecuta primero `npm run prisma:seed`.');
  }

  await comprobarCodigosActividadSeguro();
  const especialidades = await obtenerEspecialidades();
  const ids_egresados = await crearEgresados(especialidades);
  await limpiarActividadesDemo();
  const resumen = await crearActividadesYEncuestas(autor.id_cuenta, ids_egresados);

  console.log('Seed demo listo; todos los registros son ficticios y están identificados como DEMO.');
  console.log(`Egresados: ${ids_egresados.length}`);
  console.log(`Actividades: ${resumen.actividades} (${resumen.actividades - 2} pasadas y 2 futuras)`);
  console.log(`Inscripciones: ${resumen.asistencias}; asistencias confirmadas: ${resumen.asistentes}`);
  console.log(`Informes de cierre: ${resumen.informes}`);
  console.log(`Encuestas PLATAFORMA: ${resumen.encuestas}; respuestas: ${resumen.respuestas}`);
}

main()
  .catch((error: unknown) => {
    console.error('Falló la carga de datos demo:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
