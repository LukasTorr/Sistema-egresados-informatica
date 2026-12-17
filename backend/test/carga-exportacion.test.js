const assert = require('node:assert/strict');
const test = require('node:test');
const { parse } = require('csv-parse/sync');
const { CargaMasivaService } = require('../dist/egresados/carga-masiva.service');
const { CargaMasivaController } = require('../dist/egresados/carga-masiva.controller');
const { RegistraduriaService } = require('../dist/egresados/registraduria.service');

const archivo = (contenido) => ({ originalname: 'archivo.csv', buffer: Buffer.from(contenido) });

test('la carga común identifica el CSV de Registraduría y conserva la simulación', async () => {
  const registraduria = new RegistraduriaService({});
  assert.equal(registraduria.esFormato(archivo('\ufeffRUT;NOMBRE_COMPLETO;EMAIL\n')), true);
  assert.equal(registraduria.esFormato(archivo('rut;nombres;correo\n')), false);
  const llamadas = [];
  registraduria.importar = async (csv, usuario, simulacion) => {
    llamadas.push({ csv, usuario, simulacion });
    return { importados: 3, cuentas_creadas: 0, correos_enviados: 0 };
  };
  const general = { procesar: async () => 'general' };
  const controller = new CargaMasivaController(general, registraduria);
  const csv = archivo('RUT,NOMBRE_COMPLETO,EMAIL\n');
  const resultado = await controller.cargar(csv, { sub: 1 }, true);
  assert.equal(llamadas[0].simulacion, true);
  assert.equal(resultado.simulacion, true);
  assert.equal(resultado.insertados, 3);
  assert.equal(await controller.cargar(archivo('rut;nombres;correo\n'), { sub: 1 }, false), 'general');
});

test('exporta todos los egresados con columnas, caracteres escapados y protección ante fórmulas', async () => {
  const registro = {
    rut: '12345678-5', nombres: 'María; "Ana"', apellido_paterno: '=2+2', apellido_materno: null,
    nombre_completo_original: null, sexo: 'MUJER', fecha_nacimiento: new Date('2001-07-11T00:00:00Z'),
    carrera: { nombre: 'Ingeniería' }, anio_ingreso: 2018, anio_egreso: null, anio_titulacion: 2024,
    fecha_titulacion: null, pais_residencia: 'CL', region_residencia: null, ciudad_residencia: 'Arica',
    localidad_pendiente_revision: false, correos: [{ correo: 'ana@example.test' }],
    telefonos: [{ telefono: '+56912345678' }], situaciones: [],
    estado_perfil: 'ACTIVO', fecha_creacion: new Date('2024-01-01T00:00:00Z'),
    fecha_actualizacion: new Date('2024-02-01T00:00:00Z'),
  };
  let consulta;
  const service = new CargaMasivaService({ egresado: { findMany: async (args) => { consulta = args; return [registro, { ...registro, rut: '98765432-1' }]; } } }, {});
  const csv = await service.exportar();
  assert.ok(csv.startsWith('\ufeff'));
  const filas = parse(csv, { columns: true, delimiter: ';', bom: true });
  assert.equal(filas.length, 2);
  assert.equal(consulta.take, undefined);
  assert.equal(filas[0].nombres, 'María; "Ana"');
  assert.equal(filas[0].apellido_paterno, "'=2+2");
  assert.equal(filas[0].telefonos, "'+56912345678");
  assert.equal(filas[0].fecha_nacimiento, '2001-07-11');
  assert.equal(filas[0].correo, 'ana@example.test');
  assert.equal(filas[1].rut, '98765432-1');
  assert.equal('contrasena_hash' in filas[0], false);
  const datos = await service.datosExportacion();
  assert.equal(datos.columnas.length, 25);
  assert.equal(datos.filas.length, 2);
  assert.equal(datos.filas[0][datos.columnas.indexOf('apellido_paterno')], '=2+2');
  assert.equal(datos.filas[0][datos.columnas.indexOf('telefonos')], '+56912345678');
  assert.equal(datos.filas[1][datos.columnas.indexOf('rut')], '98765432-1');
  assert.equal(datos.columnas.includes('contrasena_hash'), false);
});
