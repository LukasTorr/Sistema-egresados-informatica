import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { FormControl, FormGroup } from '@angular/forms';
import { provideRouter } from '@angular/router';
import { API_URL } from '../../core/api';
import { RegistrarEgresadoComponent } from '../../features/secretaria/registrar/registrar-egresado.component';
import { SelectorComponent } from './selector.component';

describe('SelectorComponent', () => {
  it('busca sin tildes y selecciona con el teclado sin perder el valor del formulario', fakeAsync(() => {
    const fixture = TestBed.createComponent(SelectorComponent);
    const selector = fixture.componentInstance;
    const form = new FormGroup({ pais: new FormControl('', { nonNullable: true }) });
    selector.inputId = 'pais-prueba';
    selector.nombre = 'país';
    selector.control = form.controls.pais;
    selector.buscar = true;
    selector.opciones = [
      { valor: 'CL', etiqueta: 'Chile' },
      { valor: 'DE', etiqueta: 'Alemania' },
      { valor: 'CI', etiqueta: 'Costa de Marfil' },
      { valor: 'AT', etiqueta: 'Austria' },
      { valor: 'XX', etiqueta: 'País de prueba' },
    ];
    const cambio = spyOn(selector.seleccionCambio, 'emit');
    fixture.detectChanges();
    fixture.nativeElement.querySelector('.activador').click();
    fixture.detectChanges();
    tick();
    const input: HTMLInputElement = fixture.nativeElement.querySelector('.busqueda');
    input.value = 'pais';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('[role=option]').length).toBe(1);
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    fixture.detectChanges();
    tick();
    expect(form.controls.pais.value).toBe('XX');
    expect(form.dirty).toBeTrue();
    expect(cambio).toHaveBeenCalledTimes(1);
    expect(fixture.nativeElement.querySelector('.activador').textContent).toContain('País de prueba');
    expect(fixture.nativeElement.querySelector('[role=listbox]')).toBeNull();
  }));

  it('permite limpiar la selección y refleja reinicios del formulario', () => {
    const fixture = TestBed.createComponent(SelectorComponent);
    const selector = fixture.componentInstance;
    selector.inputId = 'sexo-prueba';
    selector.nombre = 'sexo';
    selector.control = new FormControl('MUJER', { nonNullable: true });
    selector.opciones = [{ valor: 'MUJER', etiqueta: 'Mujer' }];
    selector.vacio = 'Sin informar';
    fixture.detectChanges();
    fixture.nativeElement.querySelector('.activador').click();
    fixture.detectChanges();
    fixture.nativeElement.querySelector('[role=option]').click();
    fixture.detectChanges();
    expect(selector.control.value).toBe('');
    expect(fixture.nativeElement.querySelector('.activador').textContent).toContain('Sin informar');
    selector.control.reset('MUJER');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.activador').textContent).toContain('Mujer');
  });
});

describe('Selectores en registro', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('al cambiar de país limpia región y ciudad y carga el nuevo catálogo', fakeAsync(() => {
    const fixture = TestBed.createComponent(RegistrarEgresadoComponent);
    const component = fixture.componentInstance;
    http.expectOne(`${API_URL}/carreras`).flush([]);
    http.expectOne(`${API_URL}/ubicaciones/paises`).flush([{ codigo: 'CL', nombre: 'Chile' }, { codigo: 'AR', nombre: 'Argentina' }]);
    component.form.patchValue({ pais_residencia: 'CL', region_residencia: '16', ciudad_residencia: 'Arica', localidad_otra: true });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#linkedin')).toBeNull();
    fixture.nativeElement.querySelector('#pais-residencia').click();
    fixture.detectChanges();
    tick();
    const input: HTMLInputElement = fixture.nativeElement.querySelector('[aria-label="Buscar país"]');
    input.value = 'Argentina';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    fixture.nativeElement.querySelector('#pais-residencia-lista [role=option]').click();
    fixture.detectChanges();
    expect(component.form.controls.pais_residencia.value).toBe('AR');
    expect(component.form.controls.region_residencia.value).toBe('');
    expect(component.form.controls.ciudad_residencia.value).toBe('');
    expect(component.form.controls.localidad_otra.value).toBeFalse();
    http.expectOne((req) => req.url === `${API_URL}/ubicaciones/regiones` && req.params.get('pais') === 'AR').flush([]);
    http.expectOne((req) => req.url === `${API_URL}/ubicaciones/ciudades` && req.params.get('pais') === 'AR').flush([]);
    tick();
  }));
});
