import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { FormArray, FormBuilder, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Observable, of, switchMap } from 'rxjs';

import { API_URL, mensajeError } from '../../../core/api';
import { descargarBlob, errorBlobAJson, nombreArchivo } from '../../../core/descargas';
import { AuthService } from '../../../core/services/auth.service';
import { formatearRut, rutValidator } from '../../../core/validators/rut.validator';
import {
  EncuestaResumen,
  SesionActividad,
  TipoActividad,
  TIPOS_ACTIVIDAD,
  etiquetaTipo,
  fechaHora,
} from './actividades.model';

interface EgresadoAsistencia {
  id_egresado: number;
  rut: string;
  nombres: string;
  apellido_paterno: string;
  apellido_materno: string | null;
  anio_egreso: number | null;
}

interface Asistencia {
  id_asistencia: number;
  id_egresado: number;
  asistio: boolean;
  egresado: EgresadoAsistencia;
}

interface Inscripcion {
  id_inscripcion: number;
  id_egresado: number;
  egresado: EgresadoAsistencia;
}

interface SesionDetalle extends SesionActividad {
  codigo_asistencia: string;
  asistencias: Asistencia[];
}

interface FilaSesion extends Inscripcion {
  id_asistencia: number | null;
  asistio: boolean;
}

type FormularioSesion = FormGroup<{
  id_sesion: FormControl<number | null>;
  titulo: FormControl<string>;
  fecha_inicio: FormControl<string>;
  fecha_termino: FormControl<string>;
  lugar: FormControl<string>;
}>;

interface ArchivoInforme {
  id_archivo: number;
  tipo: 'INFORME' | 'EVIDENCIA';
  nombre_original: string;
  mime: string;
  tamano: number;
  descripcion: string | null;
  fecha_subida: string;
}

interface InformeCierre {
  id_informe: number;
  objetivo: string;
  flujo: string;
  resultados: string | null;
  observaciones: string | null;
  total_inscritos: number;
  total_asistentes: number;
  porcentaje_asistencia: string;
  fecha_actualizacion: string;
  fecha_cierre: string | null;
  archivos: ArchivoInforme[];
}

interface ActividadDetalle {
  id_actividad: number;
  nombre: string;
  objetivo: string;
  descripcion: string | null;
  tipo: TipoActividad;
  lugar: string | null;
  fecha_inicio: string;
  fecha_termino: string | null;
  cupo: number | null;
  inscripciones: Inscripcion[];
  sesiones: SesionDetalle[];
  encuestas: EncuestaResumen[];
  informe_cierre: InformeCierre | null;
}

@Component({
  selector: 'app-actividad-detalle',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './actividad-detalle.component.html',
  styleUrls: ['../../secretaria/registrar/registrar-egresado.component.css', '../gestion.css'],
})
export class ActividadDetalleComponent {
  private readonly fb = inject(FormBuilder);
  private readonly http = inject(HttpClient);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);

  readonly etiquetaTipo = etiquetaTipo;
  readonly fechaHora = fechaHora;
  readonly tipos = TIPOS_ACTIVIDAD;

  private readonly id = Number(this.route.snapshot.paramMap.get('id'));
  private readonly base = `${API_URL}/actividades/${this.id}`;

  readonly actividad = signal<ActividadDetalle | null>(null);
  readonly mensajeOk = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly guardandoInforme = signal(false);
  readonly subiendo = signal(false);
  readonly confirmandoEliminar = signal(false);
  readonly archivoElegido = signal<File | null>(null);
  readonly editandoActividad = signal(false);
  readonly sesionSeleccionadaId = signal<number | null>(null);
  readonly confirmandoCierre = signal(false);
  readonly cerrando = signal(false);
  readonly descargando = signal(false);

  /** Un informe cerrado no se edita: ni el formulario, ni los anexos, ni la asistencia. */
  readonly cerrado = computed(() => !!this.actividad()?.informe_cierre?.fecha_cierre);
  /** Solo la Jefatura de Carrera puede reabrir un informe cerrado. */
  readonly esJefatura = computed(() => this.auth.usuarioActual()?.rolCuenta === 'ADMINISTRADOR');

  readonly sesionActual = computed(
    () =>
      this.actividad()?.sesiones.find((s) => s.id_sesion === this.sesionSeleccionadaId()) ??
      this.actividad()?.sesiones[0] ??
      null,
  );
  readonly asistentesSesion = computed((): FilaSesion[] => {
    const actividad = this.actividad();
    const sesion = this.sesionActual();
    if (!actividad || !sesion) return [];
    return actividad.inscripciones.map((inscripcion) => {
      const asistencia = sesion.asistencias.find((r) => r.id_egresado === inscripcion.id_egresado);
      return {
        ...inscripcion,
        id_asistencia: asistencia?.id_asistencia ?? null,
        asistio: asistencia?.asistio ?? false,
      };
    });
  });
  readonly asistentes = computed(() => {
    const ids =
      this.actividad()?.sesiones.flatMap((sesion) =>
        sesion.asistencias.filter((r) => r.asistio).map((r) => r.id_egresado),
      ) ?? [];
    return new Set(ids).size;
  });
  readonly inscritos = computed(() => this.actividad()?.inscripciones.length ?? 0);
  readonly porcentaje = computed(() =>
    this.inscritos() ? Math.round((this.asistentes() / this.inscritos()) * 100) : 0,
  );

  readonly formActividad = this.fb.nonNullable.group({
    nombre: ['', Validators.required],
    objetivo: ['', Validators.required],
    descripcion: [''],
    tipo: ['ENCUENTRO_EGRESADOS' as TipoActividad],
    cupo: [null as number | null, Validators.min(1)],
    sesiones: this.fb.array<FormularioSesion>([]),
  });

  readonly formAsistencia = this.fb.nonNullable.group({
    rut: ['', [Validators.required, rutValidator()]],
  });

  readonly formInforme = this.fb.nonNullable.group({
    objetivo: ['', Validators.required],
    flujo: ['', Validators.required],
    resultados: [''],
    observaciones: [''],
  });

  readonly formArchivo = this.fb.nonNullable.group({
    tipo: ['EVIDENCIA' as 'INFORME' | 'EVIDENCIA'],
    descripcion: [''],
  });

  constructor() {
    this.cargar();
  }

  get sesionesFormulario(): FormArray<FormularioSesion> {
    return this.formActividad.controls.sesiones;
  }

  nombre(e: EgresadoAsistencia): string {
    return [e.nombres, e.apellido_paterno, e.apellido_materno].filter(Boolean).join(' ');
  }

  onRutInput(evento: Event): void {
    const input = evento.target as HTMLInputElement;
    this.formAsistencia.controls.rut.setValue(formatearRut(input.value), { emitEvent: false });
  }

  registrarAsistencia(): void {
    this.limpiarMensajes();
    if (this.formAsistencia.invalid) {
      this.formAsistencia.markAllAsTouched();
      return;
    }
    const sesion = this.sesionActual();
    if (!sesion) {
      this.error.set('La actividad no tiene una sesión disponible.');
      return;
    }
    this.http
      .post<Asistencia>(`${this.base}/sesiones/${sesion.id_sesion}/asistencias`, {
        rut: this.formAsistencia.getRawValue().rut,
      })
      .subscribe({
        next: (a) => {
          this.formAsistencia.reset();
          this.mensajeOk.set(`Asistencia registrada en «${sesion.titulo}»: ${this.nombre(a.egresado)}.`);
          this.cargar();
        },
        error: (err) => this.error.set(mensajeError(err, 'No fue posible registrar la asistencia.')),
      });
  }

  alternarAsistencia(a: FilaSesion): void {
    const sesion = this.sesionActual();
    if (!sesion) return;
    this.limpiarMensajes();
    this.http
      .patch(`${this.base}/sesiones/${sesion.id_sesion}/asistencias/${a.id_egresado}`, {
        asistio: !a.asistio,
      })
      .subscribe({
        next: () => this.cargar(),
        error: (err) => this.error.set(mensajeError(err, 'No fue posible actualizar la asistencia.')),
      });
  }

  quitar(a: FilaSesion): void {
    this.limpiarMensajes();
    this.http.delete(`${this.base}/asistencias/${a.id_egresado}`).subscribe({
      next: () => this.cargar(),
      error: (err) => this.error.set(mensajeError(err, 'No fue posible quitar al egresado.')),
    });
  }

  guardarInforme(): void {
    this.limpiarMensajes();
    if (this.formInforme.invalid) {
      this.formInforme.markAllAsTouched();
      return;
    }
    const v = this.formInforme.getRawValue();
    this.guardandoInforme.set(true);
    this.http
      .put(`${this.base}/informe`, {
        objetivo: v.objetivo,
        flujo: v.flujo,
        resultados: v.resultados || undefined,
        observaciones: v.observaciones || undefined,
      })
      .subscribe({
        next: () => {
          this.guardandoInforme.set(false);
          this.mensajeOk.set('Informe de cierre guardado. Ya puedes adjuntar el PDF y las evidencias.');
          this.cargar();
        },
        error: (err) => {
          this.guardandoInforme.set(false);
          this.error.set(mensajeError(err, 'No fue posible guardar el informe.'));
        },
      });
  }

  elegirArchivo(evento: Event): void {
    this.archivoElegido.set((evento.target as HTMLInputElement).files?.[0] ?? null);
  }

  subirArchivo(input: HTMLInputElement): void {
    this.limpiarMensajes();
    const archivo = this.archivoElegido();
    if (!archivo) {
      this.error.set('Selecciona un archivo.');
      return;
    }
    const v = this.formArchivo.getRawValue();
    const datos = new FormData();
    datos.append('archivo', archivo);
    datos.append('tipo', v.tipo);
    if (v.descripcion) datos.append('descripcion', v.descripcion);
    this.subiendo.set(true);
    this.http.post(`${this.base}/informe/archivos`, datos).subscribe({
      next: () => {
        this.subiendo.set(false);
        input.value = '';
        this.archivoElegido.set(null);
        this.formArchivo.reset({ tipo: 'EVIDENCIA', descripcion: '' });
        this.mensajeOk.set('Archivo subido.');
        this.cargar();
      },
      error: (err) => {
        this.subiendo.set(false);
        this.error.set(mensajeError(err, 'No fue posible subir el archivo.'));
      },
    });
  }

  /**
   * Cierra el informe y descarga su PDF. Si el formulario tiene cambios sin guardar,
   * primero los guarda para que el PDF salga con lo que se ve en pantalla.
   */
  cerrarInforme(): void {
    this.limpiarMensajes();
    const a = this.actividad();
    if (!a) return;
    if (this.formInforme.invalid) {
      this.formInforme.markAllAsTouched();
      this.confirmandoCierre.set(false);
      this.error.set('Completa el objetivo y el flujo de la actividad antes de cerrar el informe.');
      return;
    }
    const v = this.formInforme.getRawValue();
    const guardar$: Observable<unknown> =
      !a.informe_cierre || this.formInforme.dirty
        ? this.http.put(`${this.base}/informe`, {
            objetivo: v.objetivo,
            flujo: v.flujo,
            resultados: v.resultados || undefined,
            observaciones: v.observaciones || undefined,
          })
        : of(null);
    this.cerrando.set(true);
    guardar$
      .pipe(
        switchMap(() =>
          errorBlobAJson(this.http.post(`${this.base}/informe/cerrar`, {}, { responseType: 'blob' })),
        ),
      )
      .subscribe({
        next: (pdf) => {
          this.cerrando.set(false);
          this.confirmandoCierre.set(false);
          descargarBlob(pdf, `informe-cierre-${nombreArchivo(a.nombre)}.pdf`);
          this.formInforme.markAsPristine();
          this.mensajeOk.set('Informe cerrado. El PDF se descargó y quedó guardado en los archivos del informe.');
          this.cargar();
        },
        error: (err) => {
          this.cerrando.set(false);
          this.confirmandoCierre.set(false);
          this.error.set(mensajeError(err, 'No fue posible cerrar el informe.'));
          this.cargar();
        },
      });
  }

  descargarPdf(): void {
    this.limpiarMensajes();
    const a = this.actividad();
    if (!a) return;
    this.descargando.set(true);
    errorBlobAJson(this.http.get(`${this.base}/informe/pdf`, { responseType: 'blob' })).subscribe({
      next: (pdf) => {
        this.descargando.set(false);
        descargarBlob(pdf, `informe-cierre-${nombreArchivo(a.nombre)}.pdf`);
      },
      error: (err) => {
        this.descargando.set(false);
        this.error.set(mensajeError(err, 'No fue posible generar el PDF.'));
      },
    });
  }

  reabrirInforme(): void {
    this.limpiarMensajes();
    this.http.post(`${this.base}/informe/reabrir`, {}).subscribe({
      next: () => {
        this.mensajeOk.set('Informe reabierto.');
        this.cargar();
      },
      error: (err) => this.error.set(mensajeError(err, 'No fue posible reabrir el informe.')),
    });
  }

  verArchivo(a: ArchivoInforme): void {
    this.http.get(`${API_URL}/actividades/informes/archivos/${a.id_archivo}`, { responseType: 'blob' }).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        if (blob.type.startsWith('application/pdf') || blob.type.startsWith('image/')) {
          window.open(url, '_blank');
        } else {
          // CSV y Excel no se ven en el navegador: se descargan con su nombre original.
          const enlace = document.createElement('a');
          enlace.href = url;
          enlace.download = a.nombre_original;
          enlace.click();
        }
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      },
      error: (err) => this.error.set(mensajeError(err, 'No fue posible abrir el archivo.')),
    });
  }

  eliminarArchivo(a: ArchivoInforme): void {
    this.limpiarMensajes();
    this.http.delete(`${API_URL}/actividades/informes/archivos/${a.id_archivo}`).subscribe({
      next: () => this.cargar(),
      error: (err) => this.error.set(mensajeError(err, 'No fue posible eliminar el archivo.')),
    });
  }

  tamano(bytes: number): string {
    return bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.ceil(bytes / 1024)} KB`;
  }

  seleccionarSesion(evento: Event): void {
    const id = Number((evento.target as HTMLSelectElement).value);
    this.sesionSeleccionadaId.set(Number.isInteger(id) ? id : null);
  }

  agregarSesion(): void {
    this.sesionesFormulario.push(this.nuevaSesionFormulario());
  }

  quitarSesion(indice: number): void {
    if (this.sesionesFormulario.length > 1) this.sesionesFormulario.removeAt(indice);
  }

  guardarActividad(): void {
    this.limpiarMensajes();
    if (this.formActividad.invalid) {
      this.formActividad.markAllAsTouched();
      return;
    }
    const v = this.formActividad.getRawValue();
    this.http
      .patch(this.base, {
        nombre: v.nombre,
        objetivo: v.objetivo,
        descripcion: v.descripcion || undefined,
        tipo: v.tipo,
        cupo: v.cupo || undefined,
        sesiones: v.sesiones.map((sesion) => ({
          id_sesion: sesion.id_sesion ?? undefined,
          titulo: sesion.titulo,
          fecha_inicio: new Date(sesion.fecha_inicio).toISOString(),
          fecha_termino: sesion.fecha_termino ? new Date(sesion.fecha_termino).toISOString() : undefined,
          lugar: sesion.lugar || undefined,
        })),
      })
      .subscribe({
        next: () => {
          this.editandoActividad.set(false);
          this.formActividad.markAsPristine();
          this.mensajeOk.set('Actividad y sesiones actualizadas.');
          this.cargar();
        },
        error: (err) => this.error.set(mensajeError(err, 'No fue posible actualizar la actividad.')),
      });
  }

  private nuevaSesionFormulario(sesion?: SesionActividad): FormularioSesion {
    return new FormGroup({
      id_sesion: new FormControl<number | null>(sesion?.id_sesion ?? null),
      titulo: new FormControl(sesion?.titulo ?? `Sesión ${this.sesionesFormulario.length + 1}`, {
        nonNullable: true,
        validators: [Validators.required],
      }),
      fecha_inicio: new FormControl(sesion ? this.fechaInput(sesion.fecha_inicio) : '', {
        nonNullable: true,
        validators: [Validators.required],
      }),
      fecha_termino: new FormControl(sesion ? this.fechaInput(sesion.fecha_termino) : '', {
        nonNullable: true,
      }),
      lugar: new FormControl(sesion?.lugar ?? '', { nonNullable: true }),
    });
  }

  private fechaInput(fecha: string | null): string {
    if (!fecha) return '';
    const valor = new Date(fecha);
    return new Date(valor.getTime() - valor.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  }

  regenerarCodigo(): void {
    const sesion = this.sesionActual();
    if (!sesion) return;
    this.limpiarMensajes();
    this.http
      .post<{ codigo_asistencia: string }>(
        `${this.base}/sesiones/${sesion.id_sesion}/codigo-asistencia`,
        {},
      )
      .subscribe({
        next: (r) => {
          this.actividad.update((a) =>
            a
              ? {
                  ...a,
                  sesiones: a.sesiones.map((s) =>
                    s.id_sesion === sesion.id_sesion ? { ...s, codigo_asistencia: r.codigo_asistencia } : s,
                  ),
                }
              : a,
          );
          this.mensajeOk.set(`Se generó un código nuevo para «${sesion.titulo}». El anterior ya no sirve.`);
        },
        error: (err) => this.error.set(mensajeError(err, 'No fue posible generar el código.')),
      });
  }

  /** HU-08: lista de asistentes en CSV (se abre en Excel). */
  descargarLista(): void {
    const a = this.actividad();
    if (!a) return;
    const celda = (v: string | number | null) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const filas = [
      ['RUT', 'Nombre', 'Año de egreso', ...a.sesiones.map((sesion) => sesion.titulo)].map(celda).join(';'),
      ...a.inscripciones.map((inscripcion) =>
        [
          inscripcion.egresado.rut,
          this.nombre(inscripcion.egresado),
          inscripcion.egresado.anio_egreso,
          ...a.sesiones.map((sesion) =>
            sesion.asistencias.find((r) => r.id_egresado === inscripcion.id_egresado)?.asistio
              ? 'Asistió'
              : 'No asistió',
          ),
        ]
          .map(celda)
          .join(';'),
      ),
    ];
    const blob = new Blob(['\ufeff' + filas.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = `asistencia-${a.nombre.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`;
    enlace.click();
    URL.revokeObjectURL(url);
  }

  eliminarActividad(): void {
    this.http.delete(this.base).subscribe({
      next: () => this.router.navigate(['..'], { relativeTo: this.route }),
      error: (err) => {
        this.confirmandoEliminar.set(false);
        this.error.set(mensajeError(err, 'No fue posible eliminar la actividad.'));
      },
    });
  }

  private limpiarMensajes(): void {
    this.mensajeOk.set(null);
    this.error.set(null);
  }

  private cargar(): void {
    this.http.get<ActividadDetalle>(this.base).subscribe({
      next: (a) => {
        const primeraCarga = !this.actividad();
        this.actividad.set(a);
        if (!a.sesiones.some((sesion) => sesion.id_sesion === this.sesionSeleccionadaId())) {
          this.sesionSeleccionadaId.set(a.sesiones[0]?.id_sesion ?? null);
        }
        if (primeraCarga || this.formActividad.pristine) {
          this.formActividad.patchValue({
            nombre: a.nombre,
            objetivo: a.objetivo,
            descripcion: a.descripcion ?? '',
            tipo: a.tipo,
            cupo: a.cupo,
          });
          this.sesionesFormulario.clear();
          a.sesiones.forEach((sesion) => this.sesionesFormulario.push(this.nuevaSesionFormulario(sesion)));
        }
        if (a.informe_cierre?.fecha_cierre) this.formInforme.disable();
        else this.formInforme.enable();
        if (primeraCarga || this.formInforme.pristine) {
          const i = a.informe_cierre;
          this.formInforme.reset({
            objetivo: i?.objetivo ?? a.objetivo,
            flujo: i?.flujo ?? '',
            resultados: i?.resultados ?? '',
            observaciones: i?.observaciones ?? '',
          });
        }
      },
      error: (err) => this.error.set(mensajeError(err, 'No fue posible cargar la actividad.')),
    });
  }
}
