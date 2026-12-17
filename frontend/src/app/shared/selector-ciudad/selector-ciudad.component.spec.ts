import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { FormControl, FormGroup } from '@angular/forms';
import { provideRouter } from '@angular/router';
import { API_URL } from '../../core/api';
import { DirectorioComponent } from '../../features/gestion/directorio/directorio.component';
import { RegistrarEgresadoComponent } from '../../features/secretaria/registrar/registrar-egresado.component';
import { SelectorCiudadComponent } from './selector-ciudad.component';

describe('SelectorCiudadComponent', () => {
  it('filtra sin tildes y selecciona con el teclado marcando el formulario como modificado', () => {
    const fixture = TestBed.createComponent(SelectorCiudadComponent);
    const componente = fixture.componentInstance;
    const formulario = new FormGroup({
      ciudad: new FormControl('', { nonNullable: true }),
      otra: new FormControl(false, { nonNullable: true }),
    });
    componente.inputId = 'ciudad-prueba';
    componente.ciudad = formulario.controls.ciudad;
    componente.otra = formulario.controls.otra;
    componente.ciudades = ['Arica', 'Valparaíso', 'Santiago'];
    componente.paisSeleccionado = true;
    fixture.detectChanges();

    const input: HTMLInputElement = fixture.nativeElement.querySelector('input');
    input.value = 'valparaiso';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('[role=option]').length).toBe(1);
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    fixture.detectChanges();
    expect(formulario.controls.ciudad.value).toBe('Valparaíso');
    expect(formulario.dirty).toBeTrue();
    expect(fixture.nativeElement.querySelector('[role=listbox]')).toBeNull();
  });

  it('permite recorrer todas las ciudades y conserva el texto al cambiar de modo', () => {
    const fixture = TestBed.createComponent(SelectorCiudadComponent);
    const componente = fixture.componentInstance;
    const formulario = new FormGroup({
      ciudad: new FormControl('', { nonNullable: true }),
      otra: new FormControl(false, { nonNullable: true }),
    });
    componente.inputId = 'ciudad-prueba';
    componente.ciudad = formulario.controls.ciudad;
    componente.otra = formulario.controls.otra;
    componente.ciudades = Array.from({ length: 450 }, (_, i) => `Ciudad ${i}`);
    componente.paisSeleccionado = true;
    fixture.detectChanges();
    componente.abrir();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('[role=option]').length).toBe(200);
    const lista: HTMLElement = fixture.nativeElement.querySelector('[role=listbox]');
    lista.scrollTop = lista.scrollHeight;
    lista.dispatchEvent(new Event('scroll'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('[role=option]').length).toBe(400);
    lista.scrollTop = lista.scrollHeight;
    lista.dispatchEvent(new Event('scroll'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('[role=option]').length).toBe(450);

    formulario.controls.ciudad.setValue('Pueblo Nuevo');
    fixture.nativeElement.querySelector('.enlace').click();
    fixture.detectChanges();
    expect(formulario.controls.otra.value).toBeTrue();
    expect(formulario.dirty).toBeTrue();
    expect(fixture.nativeElement.querySelector('input').value).toBe('Pueblo Nuevo');
    fixture.nativeElement.querySelector('.enlace').click();
    expect(formulario.controls.ciudad.value).toBe('Pueblo Nuevo');
    expect(formulario.controls.otra.value).toBeFalse();
  });
});

describe('Ubicaciones en formularios administrativos', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('envía otra localidad al registrar un egresado', () => {
    const componente = TestBed.createComponent(RegistrarEgresadoComponent).componentInstance;
    http.expectOne(`${API_URL}/carreras`).flush([]);
    http.expectOne(`${API_URL}/ubicaciones/paises`).flush([]);
    componente.form.patchValue({
      nombres: 'Ana', apellidoPaterno: 'Pérez', rut: '12345678-5',
      correo: 'ana@example.com', telefono: '123456789', anioIngreso: '2018',
      anioTitulacion: '2024', pais_residencia: 'CL', region_residencia: '16',
      ciudad_residencia: 'Pueblo Nuevo', localidad_otra: true,
    });
    componente.form.controls.ciudad_residencia.setValue('  ');
    componente.guardar();
    expect(componente.errorServidor()).toContain('Escribe el nombre');
    http.expectNone(`${API_URL}/egresados`);
    componente.form.controls.ciudad_residencia.setValue('Pueblo Nuevo');
    componente.guardar();
    const request = http.expectOne(`${API_URL}/egresados`);
    expect(request.request.body.ciudad_residencia).toBe('Pueblo Nuevo');
    expect(request.request.body.localidad_otra).toBeTrue();
    request.flush({ acceso: null });
  });

  it('envía el cambio de modo aunque la ciudad no cambie en el directorio', () => {
    const componente = TestBed.createComponent(DirectorioComponent).componentInstance;
    http.expectOne(`${API_URL}/carreras`).flush([]);
    http.expectOne(`${API_URL}/ubicaciones/paises`).flush([]);
    http.expectOne((req) => req.url === `${API_URL}/egresados`).flush({ datos: [], total: 0, total_paginas: 1 });
    componente.abrir(1);
    http.expectOne(`${API_URL}/egresados/1`).flush({
      id_egresado: 1, nombres: 'Ana', apellido_paterno: 'Pérez', apellido_materno: null,
      pais_residencia: 'CL', region_residencia: null, ciudad_residencia: 'Arica',
      localidad_pendiente_revision: false, estado_perfil: 'INCOMPLETO', situaciones: [],
    });
    http.expectOne((req) => req.url === `${API_URL}/ubicaciones/regiones`).flush([]);
    http.expectOne((req) => req.url === `${API_URL}/ubicaciones/ciudades`).flush(['Arica']);
    http.expectOne(`${API_URL}/egresados/1/historial`).flush([]);
    componente.form.controls.localidad_otra.setValue(true);
    componente.form.controls.localidad_otra.markAsDirty();
    componente.guardar();
    const request = http.expectOne(`${API_URL}/egresados/1`);
    expect(request.request.body.ciudad_residencia).toBe('Arica');
    expect(request.request.body.localidad_otra).toBeTrue();
    request.flush({}, { status: 400, statusText: 'Bad Request' });
  });
});
