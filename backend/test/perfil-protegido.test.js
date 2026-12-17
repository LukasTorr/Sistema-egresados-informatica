const assert = require('node:assert/strict');
const test = require('node:test');
const { ValidationPipe } = require('@nestjs/common');
const { ActualizarMiPerfilDto } = require('../dist/egresados/dto/actualizar-egresado.dto');
const { EgresadosService } = require('../dist/egresados/egresados.service');

const pipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
});
const metadata = { type: 'body', metatype: ActualizarMiPerfilDto };

test('el egresado puede modificar su ciudad de residencia', async () => {
  const dto = await pipe.transform({ ciudad_residencia: 'Arica' }, metadata);
  assert.equal(dto.ciudad_residencia, 'Arica');
});

test('el egresado puede modificar nombres, apellidos y sexo con sus validaciones', async () => {
  const dto = await pipe.transform({
    nombres: '  Ana María  ', apellido_paterno: 'Pérez', apellido_materno: 'Rojas', sexo: 'MUJER',
  }, metadata);
  assert.equal(dto.nombres, 'Ana María');
  assert.equal(dto.apellido_paterno, 'Pérez');
  assert.equal(dto.apellido_materno, 'Rojas');
  assert.equal(dto.sexo, 'MUJER');
  await assert.rejects(pipe.transform({ nombres: '  ' }, metadata), { status: 400 });
  await assert.rejects(pipe.transform({ nombres: null }, metadata), { status: 400 });
  await assert.rejects(pipe.transform({ apellido_paterno: '' }, metadata), { status: 400 });
  await assert.rejects(pipe.transform({ apellido_paterno: null }, metadata), { status: 400 });
  await assert.rejects(pipe.transform({ sexo: 'INVALIDO' }, metadata), { status: 400 });
  const opcionales = await pipe.transform({ apellido_materno: null, sexo: null }, metadata);
  assert.equal(opcionales.apellido_materno, null);
  assert.equal(opcionales.sexo, null);
});

test('los cambios personales del egresado se guardan y auditan', async () => {
  const actual = {
    nombres: 'Ana', apellido_paterno: 'Pérez', apellido_materno: 'Rojas', sexo: 'MUJER',
    pais_residencia: null, anio_ingreso: null, anio_egreso: null,
    anio_titulacion: null, fecha_titulacion: null,
  };
  let guardado;
  let movimientos;
  const tx = {
    movimiento_perfil: { createMany: async ({ data }) => { movimientos = data; } },
    egresado: { update: async ({ where, data }) => { guardado = { where, data }; return data; } },
  };
  const prisma = {
    egresado: { findUnique: async () => actual },
    $transaction: async (fn) => fn(tx),
  };
  const service = new EgresadosService(prisma, {}, {});
  await service.actualizarMiPerfil(
    { id_egresado: 7, sub: 10 },
    { nombres: 'Ana María', apellido_paterno: 'Soto', apellido_materno: null, sexo: null },
  );
  assert.deepEqual(guardado.where, { id_egresado: 7 });
  assert.deepEqual(guardado.data, { nombres: 'Ana María', apellido_paterno: 'Soto', apellido_materno: null, sexo: null });
  assert.deepEqual(movimientos.map((m) => [m.campo, m.id_cuenta_autor]), [
    ['nombres', 10], ['apellido_paterno', 10], ['apellido_materno', 10], ['sexo', 10],
  ]);
});

test('el egresado no puede modificar RUT, nacimiento o datos académicos', async () => {
  for (const [campo, valor] of Object.entries({
    rut: '12345678-5',
    id_carrera: 1,
    anio_ingreso: 2020,
    anio_egreso: 2025,
    anio_titulacion: 2026,
    fecha_nacimiento: '1995-02-01',
    fecha_titulacion: '2026-01-01',
  })) {
    await assert.rejects(pipe.transform({ [campo]: valor }, metadata), { status: 400 });
  }
});
