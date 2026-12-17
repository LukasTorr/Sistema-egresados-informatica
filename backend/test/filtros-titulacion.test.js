const assert = require('node:assert/strict');
const test = require('node:test');
const { ComunicacionesService } = require('../dist/comunicaciones/comunicaciones.service');
const { EgresadosService } = require('../dist/egresados/egresados.service');

test('el filtro del directorio usa titulación y no convierte el egreso histórico', async () => {
  let where;
  const prisma = {
    egresado: {
      count: ({ where: w }) => { where = w; return Promise.resolve(0); },
      findMany: async () => [],
    },
    $transaction: async (acciones) => Promise.all(acciones),
  };
  await new EgresadosService(prisma, {}, {}).listar({ anio_titulacion_desde: 2020, anio_titulacion_hasta: 2024 });
  assert.deepEqual(where.anio_titulacion, { gte: 2020, lte: 2024 });
  assert.equal(where.anio_egreso, undefined);
});

test('la audiencia respeta filtros históricos de egreso y nuevos de titulación', async () => {
  const prisma = { egresado: { findUniqueOrThrow: async () => ({
    id_carrera: 2, anio_egreso: 2020, anio_titulacion: 2024,
  }) } };
  const filtro = await new ComunicacionesService(prisma, {}).filtroDestinatario({ id_egresado: 1 });
  assert.deepEqual(filtro.AND[1], { OR: [{ anio_egreso_desde: null }, { anio_egreso_desde: { lte: 2020 } }] });
  assert.deepEqual(filtro.AND[3], { OR: [{ anio_titulacion_desde: null }, { anio_titulacion_desde: { lte: 2024 } }] });
});
