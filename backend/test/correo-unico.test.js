const assert = require('node:assert/strict');
const test = require('node:test');
const bcrypt = require('bcryptjs');
const { ValidationPipe } = require('@nestjs/common');
const { RolCuenta } = require('@prisma/client');
const { EgresadosService } = require('../dist/egresados/egresados.service');
const { EgresadosController } = require('../dist/egresados/egresados.controller');
const { CrearEgresadoDto } = require('../dist/egresados/dto/crear-egresado.dto');
const { CambiarMiCorreoDto } = require('../dist/egresados/dto/contacto.dto');

async function entorno(conflicto = false) {
  const hash = await bcrypt.hash('clave-correcta', 4);
  const cuenta = { id_cuenta: 1, correo: 'antes@example.com', contrasena_hash: hash, activo: true };
  const contacto = { id_correo: 3, correo: 'antes@example.com', es_principal: true };
  const cambios = { cuentas: [], contactos: [], codigos: [], movimientos: [] };
  const tx = {
    cuenta: {
      findUnique: async ({ where }) => where.id_cuenta ? cuenta : (conflicto ? { id_cuenta: 2 } : null),
      update: async ({ data }) => { cambios.cuentas.push(data); },
    },
    egresado: {
      findUnique: async ({ include }) => include
        ? { id_cuenta: 1, cuenta, correos: [contacto] }
        : { id_cuenta: 1 },
    },
    egresado_correo: {
      update: async ({ data }) => { cambios.contactos.push(data); return data; },
      findFirst: async () => contacto,
    },
    codigo_recuperacion: { updateMany: async (datos) => { cambios.codigos.push(datos); } },
    movimiento_perfil: { create: async ({ data }) => { cambios.movimientos.push(data); } },
  };
  const prisma = {
    cuenta: { findUnique: async () => cuenta },
    $transaction: async (fn) => fn(tx),
  };
  const jwt = { signAsync: async (payload) => `token:${payload.correo}` };
  return { service: new EgresadosService(prisma, {}, {}, jwt), cambios };
}

const usuario = { sub: 1, rol: RolCuenta.EGRESADO, id_egresado: 7 };

test('cambiar correo actualiza acceso y contacto, invalida códigos y renueva la sesión', async () => {
  const { service, cambios } = await entorno();
  const resultado = await service.cambiarMiCorreo(usuario, {
    correo: 'nuevo@example.com', contrasena_actual: 'clave-correcta',
  });
  assert.equal(resultado.access_token, 'token:nuevo@example.com');
  assert.deepEqual(cambios.cuentas, [{ correo: 'nuevo@example.com', fecha_verificacion: null }]);
  assert.equal(cambios.contactos[0].correo, 'nuevo@example.com');
  assert.equal(cambios.contactos[0].es_principal, true);
  assert.equal(cambios.codigos[0].where.fecha_uso, null);
  assert.ok(cambios.codigos[0].data.fecha_uso instanceof Date);
  assert.equal(cambios.movimientos[0].campo, 'correo');
});

test('contraseña incorrecta o correo usado no modifican datos', async () => {
  const incorrecta = await entorno();
  await assert.rejects(incorrecta.service.cambiarMiCorreo(usuario, {
    correo: 'nuevo@example.com', contrasena_actual: 'incorrecta',
  }), { status: 400 });
  assert.equal(incorrecta.cambios.cuentas.length, 0);
  const repetido = await entorno(true);
  await assert.rejects(repetido.service.cambiarMiCorreo(usuario, {
    correo: 'ocupado@example.com', contrasena_actual: 'clave-correcta',
  }), { status: 409 });
  assert.equal(repetido.cambios.cuentas.length, 0);
});

test('las rutas generales de correo quedan restringidas al personal', () => {
  for (const nombre of ['agregarCorreo', 'actualizarCorreo', 'eliminarCorreo']) {
    const roles = Reflect.getMetadata('roles', EgresadosController.prototype[nombre]);
    assert.ok(roles.includes(RolCuenta.FUNCIONARIO));
    assert.ok(!roles.includes(RolCuenta.EGRESADO));
  }
});

test('el DTO exige un correo válido y una contraseña; el alta acepta como máximo uno', async () => {
  const pipe = new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true });
  const cambio = { type: 'body', metatype: CambiarMiCorreoDto };
  const dto = await pipe.transform({ correo: ' NUEVO@EXAMPLE.COM ', contrasena_actual: 'clave' }, cambio);
  assert.equal(dto.correo, 'nuevo@example.com');
  await assert.rejects(pipe.transform({ correo: 'invalido', contrasena_actual: 'clave' }, cambio), { status: 400 });
  await assert.rejects(pipe.transform({ correo: 'nuevo@example.com', contrasena_actual: '' }, cambio), { status: 400 });
  const alta = { type: 'body', metatype: CrearEgresadoDto };
  await assert.rejects(pipe.transform({
    rut: '12345678-5', nombres: 'Ana', apellido_paterno: 'Pérez',
    correos: [{ correo: 'uno@example.com' }, { correo: 'dos@example.com' }],
    situacion_laboral: { estado_laboral: 'ESTUDIANDO' },
  }, alta), (error) => {
    assert.ok(error.getResponse().message.includes('Solo se permite un correo por egresado'));
    return true;
  });
});
