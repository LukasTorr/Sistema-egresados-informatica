import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API_URL } from '../../../core/api';
import { CargaMasivaComponent } from './carga-masiva.component';

describe('Carga masiva de egresados', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CargaMasivaComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  function crear() {
    const fixture = TestBed.createComponent(CargaMasivaComponent);
    http.expectOne(`${API_URL}/egresados/accesos-pendientes`).flush({
      sin_cuenta: 0, sin_ingresar: 0, sin_correo: 0, correo_habilitado: false,
    });
    fixture.detectChanges();
    return fixture;
  }

  it('envía el CSV seleccionado por la carga común sin solicitar revisión', () => {
    const fixture = crear();
    const component = fixture.componentInstance;
    const archivo = new File(['datos'], 'datos.csv', { type: 'text/csv' });
    component.archivo.set(archivo);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Flujo de la carga');
    expect(fixture.nativeElement.textContent).not.toContain('Revisar archivo');
    component.procesar(false);
    const solicitud = http.expectOne((req) => req.url === `${API_URL}/egresados/carga-masiva`);
    expect(solicitud.request.params.get('simulacion')).toBe('false');
    expect(solicitud.request.body.get('archivo')).toBe(archivo);
    solicitud.flush({ simulacion: false, total_filas: 1, insertados: 1, con_errores: 0, errores: [] });
    http.expectOne(`${API_URL}/egresados/accesos-pendientes`).flush({
      sin_cuenta: 1, sin_ingresar: 0, sin_correo: 0, correo_habilitado: false,
    });
    expect(component.resultado()?.insertados).toBe(1);
  });

  it('descarga un Excel con los egresados existentes', async () => {
    const fixture = crear();
    let archivo: Blob | undefined;
    let listo: () => void = () => {};
    const generado = new Promise<void>((resolve) => listo = resolve);
    spyOn(URL, 'createObjectURL').and.callFake((blob) => {
      if (blob instanceof Blob) archivo = blob;
      listo();
      return 'blob:prueba';
    });
    spyOn(URL, 'revokeObjectURL');
    spyOn(HTMLAnchorElement.prototype, 'click');
    fixture.componentInstance.descargarEgresados();
    const solicitud = http.expectOne(`${API_URL}/egresados/carga-masiva/exportar-datos`);
    solicitud.flush({
      columnas: ['rut', 'anio_egreso', 'nombres', 'localidad_pendiente_revision',
        'anio_titulacion', 'fecha_creacion', 'fecha_actualizacion', 'correo'],
      filas: [
        ['12345678-5', 2020, 'María', true, 2024, 'creada', 'actualizada', 'maria@example.test'],
        ['98765432-1', 2019, 'Ana', false, 2023, 'creada2', 'actualizada2', 'ana@example.test'],
      ],
    });
    await generado;
    expect(archivo?.type).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    expect(HTMLAnchorElement.prototype.click).toHaveBeenCalled();
    const { Workbook } = await import('exceljs');
    const libro = new Workbook();
    await libro.xlsx.load(await archivo!.arrayBuffer());
    const hoja = libro.getWorksheet('Egresados')!;
    expect(hoja.getRow(1).values).toEqual([, 'RUT', 'Nombres', 'Año de titulación', 'Correo']);
    expect(hoja.getRow(2).values).toEqual([, '12345678-5', 'María', 2024, 'maria@example.test']);
    expect(hoja.getRow(3).values).toEqual([, '98765432-1', 'Ana', 2023, 'ana@example.test']);
    expect(hoja.getCell('A1').fill).toBeUndefined();
    expect(hoja.getCell('A1').font).toEqual(hoja.getCell('A2').font);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:prueba');
    expect(fixture.componentInstance.exportando()).toBeFalse();
  }, 30000);

  it('informa los errores al obtener los egresados', () => {
    const component = crear().componentInstance;
    component.descargarEgresados();
    http.expectOne(`${API_URL}/egresados/carga-masiva/exportar-datos`)
      .flush({ message: 'Sin autorización' }, { status: 403, statusText: 'Forbidden' });
    expect(component.error()).toContain('Sin autorización');
    expect(component.exportando()).toBeFalse();
  });

  it('no muestra un resultado anterior si la siguiente carga falla', () => {
    const component = crear().componentInstance;
    component.archivo.set(new File(['datos'], 'datos.csv'));
    component.resultado.set({ simulacion: true, total_filas: 1, insertados: 1, con_errores: 0, errores: [] });
    component.procesar(false);
    http.expectOne((req) => req.url === `${API_URL}/egresados/carga-masiva`)
      .flush({ message: 'Fecha inválida' }, { status: 400, statusText: 'Bad Request' });
    expect(component.resultado()).toBeNull();
    expect(component.error()).toContain('Fecha inválida');
  });
});
