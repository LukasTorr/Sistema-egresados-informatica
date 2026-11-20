import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';

import { API_URL, mensajeError } from '../../../core/api';

interface ErrorFila {
  fila: number;
  rut: string | null;
  errores: string[];
}

interface Pendientes {
  sin_cuenta: number;
  sin_ingresar: number;
  sin_correo: number;
  correo_habilitado: boolean;
}

interface ResultadoEnvio {
  procesados: number;
  enviados: number;
  fallidos: { id_egresado: number; rut: string; nombre: string; motivo: string }[];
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

  // Envío de contraseñas temporales a egresados ya cargados
  readonly pendientes = signal<Pendientes | null>(null);
  readonly incluirSinIngresar = signal(false);
  readonly enviandoPendientes = signal(false);
  readonly resultadoEnvio = signal<ResultadoEnvio | null>(null);
  readonly errorEnvio = signal<string | null>(null);

  constructor() {
    this.cargarPendientes();
  }

  cargarPendientes(): void {
    this.http.get<Pendientes>(`${API_URL}/egresados/accesos-pendientes`).subscribe({
      next: (p) => this.pendientes.set(p),
      error: () => this.pendientes.set(null),
    });
  }

  totalAEnviar(p: Pendientes): number {
    return p.sin_cuenta + (this.incluirSinIngresar() ? p.sin_ingresar : 0);
  }

  enviarPendientes(): void {
    const p = this.pendientes();
    if (!p) return;
    const total = this.totalAEnviar(p);
    const aviso =
      `Se enviará la contraseña temporal por correo a ${total} egresados.` +
      (this.incluirSinIngresar() && p.sin_ingresar
        ? ' A los que ya tenían cuenta se les generará una contraseña nueva y la anterior dejará de servir.'
        : '') +
      ' ¿Continuar?';
    if (!confirm(aviso)) return;
    this.errorEnvio.set(null);
    this.resultadoEnvio.set(null);
    this.enviandoPendientes.set(true);
    this.http
      .post<ResultadoEnvio>(`${API_URL}/egresados/accesos-pendientes/enviar`, {}, {
        params: { incluir_sin_ingresar: String(this.incluirSinIngresar()) },
      })
      .subscribe({
        next: (r) => {
          this.enviandoPendientes.set(false);
          this.resultadoEnvio.set(r);
          this.cargarPendientes();
        },
        error: (err) => {
          this.enviandoPendientes.set(false);
          this.errorEnvio.set(mensajeError(err, 'No fue posible enviar las contraseñas.'));
        },
      });
  }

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
          if (!r.simulacion) this.cargarPendientes();
        },
        error: (err) => {
          this.procesando.set(null);
          this.error.set(mensajeError(err, 'No fue posible procesar el archivo.'));
        },
      });
  }
}
