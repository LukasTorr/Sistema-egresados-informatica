const assert = require('node:assert/strict');
const test = require('node:test');
const { EgresadosService } = require('../dist/egresados/egresados.service');
const { UbicacionesService } = require('../dist/ubicaciones/ubicaciones.service');
const { AprobarLocalidadDto } = require('../dist/egresados/dto/aprobar-localidad.dto');
const { ValidationPipe } = require('@nestjs/common');

test('regiones y ciudades corresponden al país y la región seleccionados', () => {
  const ubicaciones = new UbicacionesService();
  assert.ok(ubicaciones.listarRegiones('CL').some((r) => r.codigo === '16' && r.nombre === 'Arica y Parinacota'));
  assert.ok(ubicaciones.listarCiudades('CL', '16').includes('Arica'));
  assert.equal(ubicaciones.ciudadValida('CL', 'Arica', '15'), null);
  assert.equal(ubicaciones.regionValida('US', '16'), false);
  assert.ok(ubicaciones.listarCiudades('CL').includes('Arica'));
});

test('no se registra una ciudad sin país ni una ciudad fuera del catálogo sin revisión', async () => {
  const prisma = { egresado: { findUnique: async () => null } };
  const service = new EgresadosService(prisma, {}, new UbicacionesService());
  const base = { rut: '12345678-5', telefonos: [{ telefono: '+56912345678' }] };
  const sinPais = await service.validarRegistro({ ...base, ciudad_residencia: 'Arica' });
  assert.ok(sinPais.some((e) => e.includes('país de residencia')));
  const desconocida = await service.validarRegistro({ ...base, pais_residencia: 'CL', ciudad_residencia: 'Ciudad inexistente' });
  assert.ok(desconocida.some((e) => e.includes('no está en el catálogo')));
  const otra = await service.validarRegistro({ ...base, pais_residencia: 'CL', ciudad_residencia: 'Ciudad inexistente', localidad_otra: true });
  assert.deepEqual(otra, []);
});

test('una aprobación no modifica una localidad que cambió desde su revisión', async () => {
  const tx = { egresado: { updateMany: async () => ({ count: 0 }) } };
  const service = new EgresadosService({ $transaction: async (fn) => fn(tx) }, {}, {});
  await assert.rejects(service.aprobarLocalidad(1, { pais_residencia: 'CL', region_residencia: '16', ciudad_residencia: 'Arica' }, { sub: 1 }), { status: 400 });
});

test('la aprobación exige confirmar también la región, incluso cuando es desconocida', async () => {
  const pipe = new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true });
  const metadata = { type: 'body', metatype: AprobarLocalidadDto };
  await assert.rejects(pipe.transform({ pais_residencia: 'CL', ciudad_residencia: 'Arica' }, metadata), { status: 400 });
  const dto = await pipe.transform({ pais_residencia: 'CL', region_residencia: null, ciudad_residencia: 'Arica' }, metadata);
  assert.equal(dto.region_residencia, null);
});

test('rechaza ciudades y regiones incompatibles y permite otra localidad', async () => {
  const service = new EgresadosService({ egresado: { findUnique: async () => null } }, {}, new UbicacionesService());
  const base = { rut: '12345678-5', telefonos: [{ telefono: '+56912345678' }], pais_residencia: 'CL' };
  assert.ok((await service.validarRegistro({ ...base, region_residencia: 'XX', ciudad_residencia: 'Arica' })).some(e => e.includes('región')));
  assert.ok((await service.validarRegistro({ ...base, region_residencia: '15', ciudad_residencia: 'Arica' })).some(e => e.includes('catálogo')));
  assert.deepEqual(await service.validarRegistro({ ...base, region_residencia: '15', ciudad_residencia: 'Poblado', localidad_otra: true }), []);
});
