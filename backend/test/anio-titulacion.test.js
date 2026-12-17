const assert = require('node:assert/strict');
const test = require('node:test');
const { ValidationPipe } = require('@nestjs/common');
const { CrearEgresadoDto } = require('../dist/egresados/dto/crear-egresado.dto');
const { EgresadosService } = require('../dist/egresados/egresados.service');

function servicio(actual = {}) {
  const prisma = {
    egresado: { findUnique: async () => ({ anio_ingreso: 2020, anio_egreso: 2023, anio_titulacion: 2025, ...actual }) },
  };
  return new EgresadosService(prisma, {}, {});
}

test('el año de titulación no puede ser anterior al ingreso al registrar', async () => {
  const prisma = { egresado: { findUnique: async () => null } };
  const service = new EgresadosService(prisma, {}, {});
  const errores = await service.validarRegistro({
    rut: '12345678-5',
    anio_ingreso: 2020,
    anio_titulacion: 2019,
    telefonos: [{ telefono: '+56912345678' }],
  });
  assert.ok(errores.includes('anio_titulacion no puede ser anterior a anio_ingreso'));
});

test('al actualizar se compara la titulación con el ingreso existente o modificado', async () => {
  const service = servicio();
  await assert.rejects(service.actualizar(1, { anio_titulacion: 2019 }, {}), {
    status: 400,
    message: 'anio_titulacion no puede ser anterior a anio_ingreso',
  });
  await assert.rejects(servicio({ anio_egreso: null }).actualizar(1, { anio_ingreso: 2026 }, {}), {
    status: 400,
    message: 'anio_titulacion no puede ser anterior a anio_ingreso',
  });
});

test('guardar titulación no modifica el año de egreso existente', async () => {
  const actual = { anio_ingreso: 2020, anio_egreso: 2023, anio_titulacion: null, pais_residencia: null };
  const tx = {
    movimiento_perfil: { createMany: async () => {} },
    egresado: { update: async ({ data }) => ({ ...actual, ...data }) },
  };
  const prisma = {
    egresado: { findUnique: async () => actual },
    $transaction: async (fn) => fn(tx),
  };
  const resultado = await new EgresadosService(prisma, {}, {}).actualizar(1, { anio_titulacion: 2025 }, { sub: 1 });
  assert.equal(resultado.anio_egreso, 2023);
  assert.equal(resultado.anio_titulacion, 2025);
});

test('el registro valida que el año de titulación sea un entero', async () => {
  const pipe = new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true });
  await assert.rejects(
    pipe.transform(
      { rut: '12345678-5', nombres: 'Juan', apellido_paterno: 'Pérez', anio_titulacion: 'texto' },
      { type: 'body', metatype: CrearEgresadoDto },
    ),
    { status: 400 },
  );
});

test('la fecha de titulación debe corresponder al año informado', async () => {
  const prisma = { egresado: { findUnique: async () => null } };
  const service = new EgresadosService(prisma, {}, {});
  const errores = await service.validarRegistro({
    rut: '12345678-5',
    anio_ingreso: 2020,
    anio_titulacion: 2025,
    fecha_titulacion: '2024-12-10',
    telefonos: [{ telefono: '+56912345678' }],
  });
  assert.ok(errores.includes('fecha_titulacion debe corresponder al anio_titulacion'));
});
