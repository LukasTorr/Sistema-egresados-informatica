import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { API_URL } from '../../../core/api';
import { AuthService } from '../../../core/services/auth.service';
import { PerfilComponent } from './perfil.component';

describe('PerfilComponent', () => {
  let http: HttpTestingController;
  const egresado = {
    id_egresado: 1, rut: '12345678-5', nombres: 'Ana', apellido_paterno: 'Pérez',
    apellido_materno: 'Rojas', ciudad_residencia: null, pais_residencia: null,
    region_residencia: null,
    localidad_pendiente_revision: false, anio_ingreso: 2018, anio_titulacion: 2024,
    fecha_titulacion: null, fecha_nacimiento: null, sexo: null, id_carrera: null,
    carrera: null, correos: [{ correo: 'antes@example.com', es_principal: true }], telefonos: [], situaciones: [],
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PerfilComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('no inventa empleo al guardar un perfil sin situación laboral', () => {
    const component = TestBed.createComponent(PerfilComponent).componentInstance;
    http.expectOne(`${API_URL}/ubicaciones/paises`).flush([]);
    http.expectOne(`${API_URL}/egresados/me`).flush(egresado);

    component.guardar();

    expect(component.form.controls.estado_laboral.value).toBe('');
    http.expectNone(`${API_URL}/egresados/1/situaciones-laborales`);
    http.expectOne(`${API_URL}/egresados/me`).flush(egresado);
  });

  it('guarda una situación laboral cuando el egresado la selecciona', () => {
    const component = TestBed.createComponent(PerfilComponent).componentInstance;
    http.expectOne(`${API_URL}/ubicaciones/paises`).flush([]);
    http.expectOne(`${API_URL}/egresados/me`).flush(egresado);
    component.form.controls.estado_laboral.setValue('ESTUDIANDO');

    component.guardar();

    const request = http.expectOne(`${API_URL}/egresados/1/situaciones-laborales`);
    expect(request.request.body.estado_laboral).toBe('ESTUDIANDO');
    request.flush({});
    http.expectOne(`${API_URL}/egresados/me`).flush(egresado);
  });

  it('guarda los datos personales editables y permite borrar los opcionales', () => {
    const component = TestBed.createComponent(PerfilComponent).componentInstance;
    http.expectOne(`${API_URL}/ubicaciones/paises`).flush([]);
    http.expectOne(`${API_URL}/egresados/me`).flush({ ...egresado, sexo: 'MUJER' });
    component.form.patchValue({ nombres: '  Ana María ', apellido_paterno: 'Soto', apellido_materno: '', sexo: '' });

    component.guardar();

    const request = http.expectOne(`${API_URL}/egresados/me`);
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({
      nombres: 'Ana María', apellido_paterno: 'Soto', apellido_materno: null, sexo: null,
    });
    request.flush({});
    http.expectOne(`${API_URL}/egresados/me`).flush(egresado);
  });

  it('permite ingresar otra localidad y la envía para revisión', () => {
    const component = TestBed.createComponent(PerfilComponent).componentInstance;
    http.expectOne(`${API_URL}/ubicaciones/paises`).flush([{ codigo: 'CL', nombre: 'Chile' }]);
    http.expectOne(`${API_URL}/egresados/me`).flush(egresado);
    component.seleccionarUbicacion('pais', 'Chile');
    http.expectOne((req) => req.url === `${API_URL}/ubicaciones/regiones`).flush([{ codigo: '16', nombre: 'Arica y Parinacota' }]);
    http.expectOne((req) => req.url === `${API_URL}/ubicaciones/ciudades` && req.params.get('pais') === 'CL')
      .flush(['Arica', 'Santiago']);
    component.form.controls.region_residencia.setValue('16');
    component.alCambiarRegion();
    http.expectOne((req) => req.url === `${API_URL}/ubicaciones/ciudades` && req.params.get('region') === '16').flush(['Arica']);
    component.cambiarModoCiudad(true);
    component.form.controls.ciudad_otra.setValue('Pueblo Nuevo');

    component.guardar();

    const request = http.expectOne(`${API_URL}/egresados/me`);
    expect(request.request.body).toEqual({
      pais_residencia: 'CL', region_residencia: '16', ciudad_residencia: 'Pueblo Nuevo', localidad_otra: true,
    });
    request.flush({});
    http.expectOne(`${API_URL}/egresados/me`).flush(egresado);
  });

  it('no guarda ciudades no reconocidas ni otra localidad vacía', () => {
    const component = TestBed.createComponent(PerfilComponent).componentInstance;
    http.expectOne(`${API_URL}/ubicaciones/paises`).flush([{ codigo: 'CL', nombre: 'Chile' }]);
    http.expectOne(`${API_URL}/egresados/me`).flush(egresado);
    component.seleccionarUbicacion('pais', 'Chile');
    http.expectOne((req) => req.url === `${API_URL}/ubicaciones/regiones`).flush([{ codigo: '16', nombre: 'Arica y Parinacota' }]);
    http.expectOne((req) => req.url === `${API_URL}/ubicaciones/ciudades`).flush(['Arica']);
    component.form.controls.region_residencia.setValue('16');
    component.alCambiarRegion();
    http.expectOne((req) => req.url === `${API_URL}/ubicaciones/ciudades`).flush(['Arica']);
    component.form.controls.ciudad_residencia.setValue('Ciudad desconocida');
    component.guardar();
    expect(component.error()).toContain('Otra localidad');
    component.cambiarModoCiudad(true);
    component.guardar();
    expect(component.error()).toContain('Escribe el nombre');
    http.expectNone((req) => req.method === 'PATCH');
  });

  it('filtra sugerencias locales y permite seleccionar con el teclado', () => {
    const component = TestBed.createComponent(PerfilComponent).componentInstance;
    http.expectOne(`${API_URL}/ubicaciones/paises`).flush([
      { codigo: 'CL', nombre: 'Chile' }, { codigo: 'US', nombre: 'Estados Unidos' },
    ]);
    http.expectOne(`${API_URL}/egresados/me`).flush(egresado);
    component.form.controls.pais_nombre.setValue('ch');
    expect(component.opcionesUbicacion('pais')).toEqual(['Chile']);
    component.abrirSugerencias('pais');
    component.navegarSugerencias(new KeyboardEvent('keydown', { key: 'Enter' }), 'pais');
    expect(component.form.controls.pais_nombre.value).toBe('Chile');
    http.expectOne((req) => req.url === `${API_URL}/ubicaciones/regiones`).flush([]);
    http.expectOne((req) => req.url === `${API_URL}/ubicaciones/ciudades`).flush(['Arica']);
  });

  it('permite recorrer todos los países y ampliar la lista de ciudades', () => {
    const component = TestBed.createComponent(PerfilComponent).componentInstance;
    const paises = Array.from({ length: 60 }, (_, i) => ({ codigo: String(i), nombre: `País ${i}` }));
    http.expectOne(`${API_URL}/ubicaciones/paises`).flush(paises);
    http.expectOne(`${API_URL}/egresados/me`).flush(egresado);
    expect(component.opcionesVisibles('pais').length).toBe(60);
    component.ciudades.set(Array.from({ length: 250 }, (_, i) => `Ciudad ${i}`));
    expect(component.opcionesVisibles('ciudad').length).toBe(200);
    const lista = document.createElement('div');
    lista.addEventListener('scroll', (evento) => component.mostrarMas(evento));
    lista.dispatchEvent(new Event('scroll'));
    expect(component.opcionesVisibles('ciudad').length).toBe(250);
  });

  it('exige un correo válido y la contraseña antes de cambiarlo', () => {
    const component = TestBed.createComponent(PerfilComponent).componentInstance;
    http.expectOne(`${API_URL}/ubicaciones/paises`).flush([]);
    http.expectOne(`${API_URL}/egresados/me`).flush(egresado);
    component.form.controls.correo.setValue('invalido');
    component.guardar();
    expect(component.error()).toContain('correo válido');
    component.form.controls.correo.setValue('nuevo@example.com');
    component.guardar();
    expect(component.error()).toContain('contraseña actual');
    http.expectNone((req) => req.method === 'PATCH');
  });

  it('cambia el correo y actualiza la sesión sin crear un segundo contacto', () => {
    const auth = TestBed.inject(AuthService);
    auth.usuarioActual.set({
      id: '1', nombres: 'Ana', apellidos: 'Pérez', rut: '12345678-5',
      correo: 'antes@example.com', rol: 'egresado', token: 'anterior',
    });
    const component = TestBed.createComponent(PerfilComponent).componentInstance;
    http.expectOne(`${API_URL}/ubicaciones/paises`).flush([]);
    http.expectOne(`${API_URL}/egresados/me`).flush(egresado);
    component.form.patchValue({ correo: ' NUEVO@EXAMPLE.COM ', contrasena_correo: 'clave' });

    component.guardar();

    const request = http.expectOne(`${API_URL}/egresados/me/correo`);
    expect(request.request.body).toEqual({ correo: 'nuevo@example.com', contrasena_actual: 'clave' });
    request.flush({ correo: 'nuevo@example.com', access_token: 'nuevo-token' });
    expect(auth.usuarioActual()?.correo).toBe('nuevo@example.com');
    expect(auth.usuarioActual()?.token).toBe('nuevo-token');
    http.expectOne(`${API_URL}/egresados/me`).flush({
      ...egresado, correos: [{ correo: 'nuevo@example.com', es_principal: true }],
    });
    expect(component.form.controls.contrasena_correo.value).toBe('');
    auth.usuarioActual.set(null);
  });
});
