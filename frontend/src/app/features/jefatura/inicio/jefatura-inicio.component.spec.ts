import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Workbook } from 'exceljs';
import { API_URL } from '../../../core/api';
import { MetricasEgresados } from '../../../core/models/metricas.model';
import { JefaturaInicioComponent } from './jefatura-inicio.component';

describe('Exportación de evidencia', () => {
  it('incluye el filtro aplicado y los indicadores de la vista', async () => {
    TestBed.configureTestingModule({
      imports: [JefaturaInicioComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const http = TestBed.inject(HttpTestingController);
    const component = TestBed.createComponent(JefaturaInicioComponent).componentInstance;
    const metricas: MetricasEgresados = {
      total_egresados: 10, perfiles_completos: 6, porcentaje_perfiles_completos: 60,
      con_situacion_laboral: 4, porcentaje_empleabilidad: 40, participantes_actividades: 2,
      porcentaje_participacion: 20, egresados_encuestados: 1, porcentaje_respuesta_encuestas: 10,
      informes_cierre: 3, asistencia_promedio: 75,
      demografia: {
        por_carrera: [{ carrera: '=Carrera', cantidad: 10 }],
        por_anio_titulacion: [{ anio_titulacion: 2020, etiqueta: '2020', cantidad: 10 }],
        por_ciudad: [{ ciudad: 'Arica', cantidad: 10 }],
      },
      empleabilidad: { total_egresados: 10, por_estado_actual: [] },
      sueldos: { total_con_situacion_actual: 4, con_dato: 0, porcentaje_con_dato: 0,
        sin_dato: 4, porcentaje_sin_dato: 100, distribucion_por_rango: [] },
      contactabilidad: { total_egresados: 10, con_correo: 8, porcentaje_con_correo: 80,
        con_telefono: 5, porcentaje_con_telefono: 50, con_dato_contacto: 8,
        porcentaje_con_dato_contacto: 80, perfiles_actualizados_12_meses: 4,
        porcentaje_actualizados_12_meses: 40 },
      participacion: { actividades_recientes: [{ id_actividad: 1, nombre: 'Encuentro',
        fecha_inicio: '2024-01-01', total_inscritos: 5, total_asistentes: 3, respuestas_encuestas_internas: 2 }] },
    };
    http.expectOne(`${API_URL}/egresados/metricas`).flush(metricas);
    component.filtroAplicado.set({ desde: 2020, hasta: 2024 });

    let archivo: Blob | undefined;
    let nombre = '';
    spyOn(URL, 'createObjectURL').and.callFake((blob) => {
      if (blob instanceof Blob) archivo = blob;
      return 'blob:prueba';
    });
    spyOn(URL, 'revokeObjectURL');
    spyOn(HTMLAnchorElement.prototype, 'click').and.callFake(function (this: HTMLAnchorElement) {
      nombre = this.download;
    });
    await component.exportarExcel();
    expect(nombre).toMatch(/^egresados-acreditacion-\d{4}-\d{2}-\d{2}\.xlsx$/);
    expect(archivo).toBeDefined();
    const libro = new Workbook();
    await libro.xlsx.load(await archivo!.arrayBuffer());
    const hoja = libro.getWorksheet('Evidencia')!;
    expect(hoja.getCell('A1').fill).toBeUndefined();
    expect(hoja.getCell('A1').font).toEqual(hoja.getCell('A2').font);
    expect(hoja.getCell('C2').value).toBe(2020);
    expect(hoja.getCell('C3').value).toBe(2024);
    expect(hoja.getCell('C4').value).toBe(10);
    const filas = hoja.getSheetValues();
    expect(JSON.stringify(filas)).toContain('=Carrera');
    expect(JSON.stringify(filas)).toContain('Asistentes: 3; respuestas PLATAFORMA: 2');
    expect(component.exportando()).toBeFalse();
    http.verify();
  }, 30000);
});
