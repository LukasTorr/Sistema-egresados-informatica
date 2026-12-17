const assert = require('node:assert/strict');
const test = require('node:test');
const { RegistraduriaService } = require('../dist/egresados/registraduria.service');

const encabezado = 'RUT,NOMBRE_COMPLETO,EMAIL,TELEFONO,ANO_INGRESO,ANO_TITULACION,FECHA_TITULACION,NOMBRE_TITULO,SEXO,FECHA_NACIMIENTO';
const fila = '12345678-5,PEREZ GONZALEZ ANA MARIA,ana@example.test,912345678,2018,2024,10/12/24,INGENIERO CIVIL EN COMPUTACIÓN E INFORMÁTICA,2,20/01/00';
const archivo = (contenido = `${encabezado}\n${fila}\n`) => ({ originalname: 'datos.csv', buffer: Buffer.from(contenido) });

function servicio() {
  const guardados = [];
  const prisma = {
    carrera: { findMany: async () => [{ id_carrera: 1, nombre: 'Ingeniería Civil en Computación e Informática' }] },
    $transaction: async (fn) => fn({
      egresado: {
        findMany: async () => [],
        create: async ({ data }) => { guardados.push(data); return { id_egresado: 1 }; },
      },
      movimiento_perfil: { create: async () => ({}) },
    }),
  };
  return { servicio: new RegistraduriaService(prisma), guardados };
}

test('importa sin revisión con nombres separados y sin crear cuentas', async () => {
  const { servicio: s, guardados } = servicio();
  const resultado = await s.importar(archivo(), { sub: 1 });
  assert.deepEqual(resultado, { importados: 1, cuentas_creadas: 0, correos_enviados: 0 });
  assert.equal(guardados[0].nombre_completo_original, 'PEREZ GONZALEZ ANA MARIA');
  assert.equal(guardados[0].apellido_paterno, 'PEREZ');
  assert.equal(guardados[0].apellido_materno, 'GONZALEZ');
  assert.equal(guardados[0].nombres, 'ANA MARIA');
  assert.equal(guardados[0].fecha_nacimiento.toISOString(), '2000-01-20T00:00:00.000Z');
  assert.equal(guardados[0].anio_titulacion, 2024);
  assert.equal(guardados[0].sexo, 'MUJER');
  assert.equal(guardados[0].situaciones, undefined);
  assert.equal(guardados[0].cuenta, undefined);
});

test('aplica el límite 69/70 para años abreviados', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2088-01-01T00:00:00Z') });
  for (const [abreviado, esperado] of [['00', '2000'], ['69', '2069'], ['70', '1970'], ['99', '1999']]) {
    const { servicio: s, guardados } = servicio();
    const dato = fila.replace('2018,2024,10/12/24', '2080,2085,10/12/85')
      .replace('20/01/00', `20/01/${abreviado}`);
    await s.importar(archivo(`${encabezado}\n${dato}\n`), { sub: 1 });
    assert.equal(guardados[0].fecha_nacimiento.toISOString(), `${esperado}-01-20T00:00:00.000Z`);
  }
});

test('conserva los años de cuatro dígitos en nacimiento y titulación', async () => {
  const { servicio: s, guardados } = servicio();
  const dato = fila.replace('20/01/00', '20/01/1969').replace('10/12/24', '10/12/2024');
  await s.importar(archivo(`${encabezado}\n${dato}\n`), { sub: 1 });
  assert.equal(guardados[0].fecha_nacimiento.toISOString(), '1969-01-20T00:00:00.000Z');
  assert.equal(guardados[0].fecha_titulacion.toISOString(), '2024-12-10T00:00:00.000Z');
});

test('rechaza fechas inválidas, futuras o posteriores al ingreso sin probar otro siglo', async () => {
  for (const fecha of ['31/02/00', '20/01/69', '20/01/2019']) {
    const { servicio: s, guardados } = servicio();
    const dato = fila.replace('20/01/00', fecha);
    await assert.rejects(s.importar(archivo(`${encabezado}\n${dato}\n`), { sub: 1 }), { status: 400 });
    assert.equal(guardados.length, 0);
  }
});

test('si una fila es inválida no se importa ninguna', async () => {
  const { servicio: s, guardados } = servicio();
  const otra = fila.replace('12345678-5', '11111111-1').replace('ana@example.test', 'otra@example.test')
    .replace('20/01/00', '31/02/00');
  await assert.rejects(s.importar(archivo(`${encabezado}\n${fila}\n${otra}\n`), { sub: 1 }), { status: 400 });
  assert.equal(guardados.length, 0);
});

test('si ya existe un registro, no se crean filas del archivo', async () => {
  let creaciones = 0;
  const prisma = {
    carrera: { findMany: async () => [{ id_carrera: 1, nombre: 'Ingeniería Civil en Computación e Informática' }] },
    $transaction: async (fn) => fn({
      egresado: {
        findMany: async () => [{ id_egresado: 10 }],
        create: async () => { creaciones++; },
      },
    }),
  };
  const s = new RegistraduriaService(prisma);
  await assert.rejects(s.importar(archivo(), { sub: 1 }), { status: 400 });
  assert.equal(creaciones, 0);
});

test('la validación no guarda egresados y detecta duplicados', async () => {
  const { servicio: s, guardados } = servicio();
  const resultado = await s.importar(archivo(), { sub: 1 }, true);
  assert.equal(resultado.importados, 1);
  assert.equal(guardados.length, 0);
  const duplicado = new RegistraduriaService({
    carrera: { findMany: async () => [{ id_carrera: 1, nombre: 'Ingeniería Civil en Computación e Informática' }] },
    $transaction: async (fn) => fn({ egresado: { findMany: async () => [{ id_egresado: 1 }] } }),
  });
  await assert.rejects(duplicado.importar(archivo(), { sub: 1 }, true), { status: 400 });
});
