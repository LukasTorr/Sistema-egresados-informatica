import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Observable, catchError, forkJoin, map, of } from 'rxjs';

import { API_URL, mensajeError } from '../../../core/api';
import { fechaLarga } from '../../../core/formato';
import { CatalogosService } from '../../../core/services/catalogos.service';

interface Telefono {
  id_telefono: number;
  telefono: string;
  es_principal: boolean;
}

interface Situacion {
  estado_laboral: string;
  empresa: string | null;
  cargo: string | null;
  rango_sueldo: string | null;
  es_actual: boolean;
}

interface Egresado {
  id_egresado: number;
  rut: string;
  nombres: string;
  apellido_paterno: string;
  apellido_materno: string | null;
  ciudad_residencia: string | null;
  anio_ingreso: number | null;
  anio_egreso: number | null;
  id_especialidad: number | null;
  especialidad: { nombre: string } | null;
  puede_editar_egreso: boolean;
  edicion_egreso_hasta: string;
  correos: { correo: string; es_principal: boolean }[];
  telefonos: Telefono[];
  situaciones: Situacion[];
}

interface SolicitudPerfil {
  etiqueta: string;
  solicitud: Observable<unknown>;
}

type ResultadoGuardado =
  | { etiqueta: string; exito: true }
  | { etiqueta: string; exito: false; error: unknown };

@Component({
  selector: 'app-perfil',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './perfil.component.html',
  styleUrls: ['../../secretaria/registrar/registrar-egresado.component.css', './perfil.component.css'],
})
export class PerfilComponent {
  private readonly fb = inject(FormBuilder);
  private readonly http = inject(HttpClient);

  readonly egresado = signal<Egresado | null>(null);
  readonly cargando = signal(true);
  readonly guardando = signal(false);
  readonly mensajeOk = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly especialidades = inject(CatalogosService).especialidades;
  readonly anios = Array.from({ length: new Date().getFullYear() - 1989 }, (_, i) => new Date().getFullYear() - i);

  readonly estados = [
    { valor: 'EMPLEADO', etiqueta: 'Empleado/a' },
    { valor: 'INDEPENDIENTE', etiqueta: 'Independiente' },
    { valor: 'DESEMPLEADO', etiqueta: 'Buscando empleo' },
    { valor: 'ESTUDIANDO', etiqueta: 'Estudiando' },
    { valor: 'OTRO', etiqueta: 'Otro' },
  ];

  readonly rangos = [
    { valor: 'MENOS_500K', etiqueta: 'Menos de $500.000' },
    { valor: 'ENTRE_500K_1M', etiqueta: '$500.000 a $1.000.000' },
    { valor: 'ENTRE_1M_1_5M', etiqueta: '$1.000.000 a $1.500.000' },
    { valor: 'ENTRE_1_5M_2M', etiqueta: '$1.500.000 a $2.000.000' },
    { valor: 'ENTRE_2M_3M', etiqueta: '$2.000.000 a $3.000.000' },
    { valor: 'MAS_3M', etiqueta: 'Más de $3.000.000' },
    { valor: 'NO_INFORMA', etiqueta: 'Prefiero no informar' },
  ];

  readonly form = this.fb.nonNullable.group({
    apellido_materno: [''],
    ciudad_residencia: [''],
    id_especialidad: [''],
    anio_ingreso: [''],
    anio_egreso: [''],
    telefono: [''],
    estado_laboral: ['EMPLEADO'],
    empresa: [''],
    cargo: [''],
    rango_sueldo: [''],
  });

  constructor() {
    this.cargar();
  }

  readonly fechaLimite = fechaLarga;

  get situacionActual(): Situacion | undefined {
    return this.egresado()?.situaciones.find((s) => s.es_actual);
  }

  get correoPrincipal(): string {
    const correos = this.egresado()?.correos ?? [];
    return (correos.find((c) => c.es_principal) ?? correos[0])?.correo ?? '—';
  }

  private cargar(alFinalizar?: (exito: boolean) => void): void {
    this.http.get<Egresado>(`${API_URL}/egresados/me`).subscribe({
      next: (e) => {
        this.egresado.set(e);
        this.cargando.set(false);
        const tel = e.telefonos.find((t) => t.es_principal) ?? e.telefonos[0];
        const sit = e.situaciones.find((s) => s.es_actual);
        this.form.reset({
          apellido_materno: e.apellido_materno ?? '',
          ciudad_residencia: e.ciudad_residencia ?? '',
          id_especialidad: e.id_especialidad ? String(e.id_especialidad) : '',
          anio_ingreso: e.anio_ingreso ? String(e.anio_ingreso) : '',
          anio_egreso: e.anio_egreso ? String(e.anio_egreso) : '',
          telefono: tel?.telefono ?? '',
          estado_laboral: sit?.estado_laboral ?? 'EMPLEADO',
          empresa: sit?.empresa ?? '',
          cargo: sit?.cargo ?? '',
          rango_sueldo: sit?.rango_sueldo ?? '',
        });
        alFinalizar?.(true);
      },
      error: (err) => {
        this.cargando.set(false);
        const mensaje = mensajeError(err, 'No fue posible recargar tu perfil desde el servidor.');
        this.error.update((actual) => [actual, mensaje].filter(Boolean).join(' '));
        alFinalizar?.(false);
      },
    });
  }

  guardar(): void {
    const e = this.egresado();
    if (!e) return;

    this.mensajeOk.set(null);
    this.error.set(null);
    this.guardando.set(true);

    const v = this.form.getRawValue();
    const base = `${API_URL}/egresados/${e.id_egresado}`;
    const peticiones: SolicitudPerfil[] = [];

    // Los datos de egreso solo se envían mientras el egresado está dentro de su año de edición.
    const egreso = e.puede_editar_egreso
      ? {
          id_especialidad: v.id_especialidad ? Number(v.id_especialidad) : undefined,
          anio_ingreso: v.anio_ingreso ? Number(v.anio_ingreso) : undefined,
          anio_egreso: v.anio_egreso ? Number(v.anio_egreso) : undefined,
        }
      : {};
    const cambioEgreso =
      e.puede_editar_egreso &&
      (egreso.id_especialidad !== (e.id_especialidad ?? undefined) ||
        egreso.anio_ingreso !== (e.anio_ingreso ?? undefined) ||
        egreso.anio_egreso !== (e.anio_egreso ?? undefined));
    if (
      cambioEgreso ||
      v.apellido_materno !== (e.apellido_materno ?? '') ||
      v.ciudad_residencia !== (e.ciudad_residencia ?? '')
    ) {
      peticiones.push({
        etiqueta: 'datos personales y de egreso',
        solicitud: this.http.patch(`${API_URL}/egresados/me`, {
            apellido_materno: v.apellido_materno || undefined,
            ciudad_residencia: v.ciudad_residencia || undefined,
            ...(cambioEgreso ? egreso : {}),
          }),
      });
    }

    const tel = e.telefonos.find((t) => t.es_principal) ?? e.telefonos[0];
    const telefono = v.telefono.trim();
    if (telefono && telefono !== tel?.telefono) {
      peticiones.push({
        etiqueta: 'teléfono',
        solicitud: tel
          ? this.http.patch(`${base}/telefonos/${tel.id_telefono}`, { telefono })
          : this.http.post(`${base}/telefonos`, { telefono, es_principal: true }),
      });
    }

    const sit = this.situacionActual;
    const cambioSituacion =
      !sit ||
      sit.estado_laboral !== v.estado_laboral ||
      (sit.empresa ?? '') !== v.empresa ||
      (sit.cargo ?? '') !== v.cargo ||
      (sit.rango_sueldo ?? '') !== v.rango_sueldo;
    if (cambioSituacion) {
      peticiones.push({
        etiqueta: 'situación laboral',
        solicitud: this.http.post(`${base}/situaciones-laborales`, {
          estado_laboral: v.estado_laboral,
          empresa: v.empresa || undefined,
          cargo: v.cargo || undefined,
          rango_sueldo: v.rango_sueldo || undefined,
        }),
      });
    }

    const guardado$: Observable<ResultadoGuardado[]> = peticiones.length
      ? forkJoin(
          peticiones.map(({ etiqueta, solicitud }) =>
            solicitud.pipe(
              map((): ResultadoGuardado => ({ etiqueta, exito: true })),
              catchError((error: unknown) =>
                of<ResultadoGuardado>({ etiqueta, exito: false, error }),
              ),
            ),
          ),
        )
      : of([]);
    guardado$.subscribe({
      next: (resultados) => {
        const exitosos = resultados.filter(
          (resultado): resultado is Extract<ResultadoGuardado, { exito: true }> => resultado.exito,
        );
        const fallidos = resultados.filter(
          (resultado): resultado is Extract<ResultadoGuardado, { exito: false }> => !resultado.exito,
        );
        if (fallidos.length) {
          const detalle = fallidos
            .map(({ etiqueta, error }) => `${etiqueta}: ${mensajeError(error, 'error desconocido')}`)
            .join(' ');
          this.error.set(`No se pudo guardar ${fallidos.map((resultado) => resultado.etiqueta).join(', ')}. ${detalle}`);
        }
        if (exitosos.length) {
          this.mensajeOk.set(`Se guardaron cambios en: ${exitosos.map((resultado) => resultado.etiqueta).join(', ')}.`);
        } else if (!fallidos.length) {
          this.mensajeOk.set('No había cambios que guardar.');
        }
        this.cargar((recargaExitosa) => {
          if (recargaExitosa) {
            this.mensajeOk.update((actual) =>
              actual ? `${actual} Estado recargado desde el servidor.` : actual,
            );
          } else if (!recargaExitosa) {
            this.error.update((actual) =>
              [actual, 'No fue posible confirmar el estado actualizado del perfil.'].filter(Boolean).join(' '),
            );
          }
          this.guardando.set(false);
        });
      },
    });
  }
}
