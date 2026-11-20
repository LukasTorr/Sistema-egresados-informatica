import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';

import { API_URL, mensajeError } from '../../../core/api';

interface ErrorFila {
  fila: number;
  rut: string | null;
  errores: string[];
}

interface ResultadoCarga {
  simulacion: boolean;
  total_filas: number;
  insertados: number;
  con_errores: number;
  errores: ErrorFila[];
  cuentas_creadas?: number;
  correos_enviados?: number;
  accesos_no_enviados?: { fila: number; rut: string; correo: string }[];
}

@Component({
  selector: 'app-carga-masiva',
  standalone: true,
  templateUrl: './carga-masiva.component.html',
  styleUrls: ['../registrar/registrar-egresado.component.css', '../../gestion/gestion.css'],
})
export class CargaMasivaComponent {
  private readonly http = inject(HttpClient);

  readonly archivo = signal<File | null>(null);
  readonly procesando = signal<'validar' | 'cargar' | null>(null);
  readonly resultado = signal<ResultadoCarga | null>(null);
  readonly error = signal<string | null>(null);
  readonly plantillaDescargada = signal(false);

  descargarPlantilla(): void {
    this.error.set(null);
    this.http.get(`${API_URL}/egresados/carga-masiva/plantilla`, { responseType: 'blob' }).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'plantilla_egresados.csv';
        a.click();
        URL.revokeObjectURL(url);
        this.plantillaDescargada.set(true);
      },
      error: (err) => this.error.set(mensajeError(err, 'No fue posible descargar la plantilla.')),
    });
  }

  elegirArchivo(evento: Event): void {
    const input = evento.target as HTMLInputElement;
    this.archivo.set(input.files?.[0] ?? null);
    this.resultado.set(null);
    this.error.set(null);
  }

  /** simulacion = true solo valida; false guarda las filas válidas. */
  procesar(simulacion: boolean): void {
    const archivo = this.archivo();
    if (!archivo) {
      this.error.set('Selecciona primero el archivo CSV.');
      return;
    }
    const datos = new FormData();
    datos.append('archivo', archivo);
    this.error.set(null);
    this.procesando.set(simulacion ? 'validar' : 'cargar');
    this.http
      .post<ResultadoCarga>(`${API_URL}/egresados/carga-masiva`, datos, {
        params: { simulacion: String(simulacion) },
      })
      .subscribe({
        next: (r) => {
          this.procesando.set(null);
          this.resultado.set(r);
        },
        error: (err) => {
          this.procesando.set(null);
          this.error.set(mensajeError(err, 'No fue posible procesar el archivo.'));
        },
      });
  }
}
