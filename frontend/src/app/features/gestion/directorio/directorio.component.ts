import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { API_URL, mensajeError } from '../../../core/api';
import { CatalogosService, Especialidad } from '../../../core/services/catalogos.service';
import { fechaHora } from '../actividades/actividades.model';

interface Situacion {
  estado_laboral: string;
  empresa: string | null;
  cargo: string | null;
  rango_sueldo: string | null;
  es_actual: boolean;
}

interface EgresadoFila {
  id_egresado: number;
  rut: string;
  nombres: string;
  apellido_paterno: string;
  apellido_materno: string | null;
  anio_egreso: number | null;
  estado_perfil: 'INCOMPLETO' | 'ACTIVO' | 'INACTIVO';
  especialidad: Especialidad | null;
  correos: { correo: string }[];
  telefonos: { telefono: string }[];
  situaciones: Situacion[];
}

interface EgresadoDetalle extends EgresadoFila {
  id_especialidad: number | null;
  ciudad_residencia: string | null;
  anio_ingreso: number | null;
  fecha_actualizacion: string;
  correos: { id_correo: number; correo: string; tipo: string; es_principal: boolean }[];
  telefonos: { id_telefono: number; telefono: string; tipo: string; es_principal: boolean }[];
  cuenta: { correo: string; activo: boolean } | null;
}

interface Movimiento {
  id_movimiento: number;
  campo: string;
  valor_anterior: string | null;
  valor_nuevo: string | null;
  fecha: string;
  autor: { correo: string } | null;
}

const ESTADOS_LABORALES: Record<string, string> = {
  EMPLEADO: 'Empleado/a',
  INDEPENDIENTE: 'Independiente',
  DESEMPLEADO: 'Buscando empleo',
  ESTUDIANDO: 'Estudiando',
  OTRO: 'Otro',
};

const ESTADOS_PERFIL: Record<string, string> = {
  ACTIVO: 'Completo',
  INCOMPLETO: 'Incompleto',
  INACTIVO: 'Inactivo',
};

/** HU-02: el personal consulta y actualiza los datos de los egresados. */
@Component({
  selector: 'app-directorio',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <header class="head head--fila">
      <div>
        <h1 class="head__title">Directorio de egresados</h1>
        <p class="head__subtitle">Busca, filtra y actualiza los datos de los egresados registrados</p>
      </div>
      <a routerLink="../registrar" class="btn btn--primary">+ Registrar egresado</a>
    </header>

    @if (mensajeOk()) {
      <div class="alert alert--ok" role="status">{{ mensajeOk() }}</div>
    }
    @if (error()) {
      <div class="alert alert--error" role="alert">{{ error() }}</div>
    }

    <form class="card" [formGroup]="filtros" (ngSubmit)="buscar()">
      <div class="row row--3">
        <div class="field">
          <label for="busqueda">RUT o nombre</label>
          <input id="busqueda" type="search" formControlName="busqueda" placeholder="Ej: 12.345.678-5 o Rojas" />
        </div>
        <div class="field">
          <label for="especialidad">Especialidad</label>
          <select id="especialidad" formControlName="id_especialidad">
            <option value="">Todas</option>
            @for (e of especialidades(); track e.id_especialidad) { <option [value]="e.id_especialidad">{{ e.nombre }}</option> }
          </select>
        </div>
        <div class="field">
          <label for="estado_laboral">Situación laboral</label>
          <select id="estado_laboral" formControlName="estado_laboral">
            <option value="">Todas</option>
            @for (e of estadosLaborales; track e[0]) { <option [value]="e[0]">{{ e[1] }}</option> }
          </select>
        </div>
      </div>
      <div class="row row--4">
        <div class="field">
          <label for="desde">Egreso desde</label>
          <input id="desde" type="number" formControlName="anio_egreso_desde" placeholder="Ej: 2015" />
        </div>
        <div class="field">
          <label for="hasta">Egreso hasta</label>
          <input id="hasta" type="number" formControlName="anio_egreso_hasta" placeholder="Ej: 2025" />
        </div>
        <div class="field">
          <label for="estado_perfil">Perfil</label>
          <select id="estado_perfil" formControlName="estado_perfil">
            <option value="">Todos</option>
            @for (e of estadosPerfil; track e[0]) { <option [value]="e[0]">{{ e[1] }}</option> }
          </select>
        </div>
        <div class="acciones">
          <button type="button" class="btn btn--outline" (click)="limpiarFiltros()">Limpiar</button>
          <button type="submit" class="btn btn--primary">Buscar</button>
        </div>
      </div>
    </form>

    <section class="card">
      <h2 class="card__title">{{ total() }} egresado(s)</h2>
      <div class="tabla-wrap">
        <table class="tabla">
          <thead>
            <tr><th>Egresado</th><th>RUT</th><th>Especialidad</th><th>Egreso</th><th>Situación</th><th>Perfil</th><th></th></tr>
          </thead>
          <tbody>
            @for (e of egresados(); track e.id_egresado) {
              <tr [class.fila--activa]="seleccionado()?.id_egresado === e.id_egresado">
                <td>
                  <strong>{{ nombre(e) }}</strong><br />
                  <span class="texto-suave">{{ e.correos.length ? e.correos[0].correo : 'Sin correo' }}</span>
                </td>
                <td>{{ e.rut }}</td>
                <td>{{ e.especialidad?.nombre ?? '—' }}</td>
                <td>{{ e.anio_egreso ?? '—' }}</td>
                <td>{{ situacion(e.situaciones[0]) }}</td>
                <td>
                  <span class="estado" [class.estado--pendiente]="e.estado_perfil === 'INCOMPLETO'" [class.estado--off]="e.estado_perfil === 'INACTIVO'">
                    {{ etiquetaPerfil(e.estado_perfil) }}
                  </span>
                </td>
                <td class="tabla__accion"><button type="button" class="btn-tabla" (click)="abrir(e.id_egresado)">Ver / editar</button></td>
              </tr>
            } @empty {
              <tr><td colspan="7" class="tabla__vacia">No hay egresados con esos filtros.</td></tr>
            }
          </tbody>
        </table>
      </div>
      @if (totalPaginas() > 1) {
        <div class="paginacion">
          <button type="button" class="btn-tabla" [disabled]="pagina() === 1" (click)="irA(pagina() - 1)">← Anterior</button>
          <span class="texto-suave">Página {{ pagina() }} de {{ totalPaginas() }}</span>
          <button type="button" class="btn-tabla" [disabled]="pagina() === totalPaginas()" (click)="irA(pagina() + 1)">Siguiente →</button>
        </div>
      }
    </section>

    @if (seleccionado(); as s) {
      <section class="card" id="ficha">
        <div class="head--fila">
          <div>
            <h2 class="card__title">{{ nombre(s) }}</h2>
            <p class="texto-suave">RUT {{ s.rut }} · actualizado {{ fechaHora(s.fecha_actualizacion) }}
              · {{ s.cuenta ? 'cuenta ' + (s.cuenta.activo ? 'activa' : 'desactivada') : 'sin cuenta en el sistema' }}</p>
          </div>
          <div class="acciones">
            @if (!s.cuenta || s.cuenta.activo) {
              <button type="button" class="btn-tabla" [disabled]="enviandoAcceso()" (click)="enviarAcceso(s)"
                title="Genera una contraseña temporal nueva y se la envía por correo">
                {{ enviandoAcceso() ? 'Enviando…' : 'Enviar contraseña temporal' }}
              </button>
            }
            <button type="button" class="btn-tabla" (click)="cerrar()">Cerrar</button>
          </div>
        </div>

        <form [formGroup]="form" (ngSubmit)="guardar()" novalidate>
          <div class="row row--3">
            <div class="field" [class.field--error]="form.controls.nombres.invalid && form.controls.nombres.touched">
              <label for="f-nombres">Nombres *</label>
              <input id="f-nombres" type="text" formControlName="nombres" />
            </div>
            <div class="field" [class.field--error]="form.controls.apellido_paterno.invalid && form.controls.apellido_paterno.touched">
              <label for="f-ap">Apellido paterno *</label>
              <input id="f-ap" type="text" formControlName="apellido_paterno" />
            </div>
            <div class="field">
              <label for="f-am">Apellido materno</label>
              <input id="f-am" type="text" formControlName="apellido_materno" />
            </div>
          </div>
          <div class="row row--4">
            <div class="field">
              <label for="f-esp">Especialidad</label>
              <select id="f-esp" formControlName="id_especialidad">
                <option value="">Sin especialidad</option>
                @for (e of especialidades(); track e.id_especialidad) { <option [value]="e.id_especialidad">{{ e.nombre }}</option> }
              </select>
            </div>
            <div class="field">
              <label for="f-ing">Año de ingreso</label>
              <input id="f-ing" type="number" formControlName="anio_ingreso" />
            </div>
            <div class="field">
              <label for="f-egr">Año de egreso</label>
              <input id="f-egr" type="number" formControlName="anio_egreso" />
            </div>
            <div class="field">
              <label for="f-perfil">Estado del perfil</label>
              <select id="f-perfil" formControlName="estado_perfil">
                @for (e of estadosPerfil; track e[0]) { <option [value]="e[0]">{{ e[1] }}</option> }
              </select>
            </div>
          </div>
          <div class="row row--2">
            <div class="field">
              <label for="f-ciudad">Ciudad de residencia</label>
              <input id="f-ciudad" type="text" formControlName="ciudad_residencia" />
            </div>
            <div class="acciones">
              <button type="submit" class="btn btn--primary" [disabled]="guardando() || form.pristine">
                {{ guardando() ? 'Guardando…' : 'Guardar cambios' }}
              </button>
            </div>
          </div>
        </form>

        <div class="row row--3 ficha">
          <div>
            <p class="metrica__label">Correos</p>
            <ul class="lista-simple">
              @for (c of s.correos; track c.id_correo) { <li>{{ c.correo }}@if (c.es_principal) { <span class="estado estado--info">Principal</span> }</li> }
              @empty { <li class="texto-suave">Sin correos</li> }
            </ul>
          </div>
          <div>
            <p class="metrica__label">Teléfonos</p>
            <ul class="lista-simple">
              @for (t of s.telefonos; track t.id_telefono) { <li>{{ t.telefono }}</li> } @empty { <li class="texto-suave">Sin teléfonos</li> }
            </ul>
          </div>
          <div>
            <p class="metrica__label">Situación laboral actual</p>
            <p class="texto">{{ situacion(actual(s)) }}</p>
            @if (actual(s)?.empresa) { <p class="texto-suave">{{ actual(s)?.cargo ?? '' }} · {{ actual(s)?.empresa }}</p> }
          </div>
        </div>

        <h3 class="subtitulo">Historial de cambios</h3>
        <div class="tabla-wrap">
          <table class="tabla">
            <thead><tr><th>Fecha</th><th>Campo</th><th>Antes</th><th>Después</th><th>Autor</th></tr></thead>
            <tbody>
              @for (m of historial(); track m.id_movimiento) {
                <tr>
                  <td>{{ fechaHora(m.fecha) }}</td>
                  <td>{{ m.campo }}</td>
                  <td>{{ m.valor_anterior ?? '—' }}</td>
                  <td>{{ m.valor_nuevo ?? '—' }}</td>
                  <td>{{ m.autor?.correo ?? 'Sistema' }}</td>
                </tr>
              } @empty {
                <tr><td colspan="5" class="tabla__vacia">Sin cambios registrados.</td></tr>
              }
            </tbody>
          </table>
        </div>
      </section>
    }
  `,
  styles: [
    `
      .paginacion { display: flex; gap: 12px; align-items: center; justify-content: flex-end; margin-top: 12px; }
      .fila--activa td { background: var(--p-info-bg); }
      .ficha { margin-top: 18px; }
      .subtitulo { font-size: 0.95rem; font-weight: 700; color: var(--p-ink); margin: 18px 0 8px; }
      .acciones { align-self: end; }
    `,
  ],
  styleUrls: ['../../secretaria/registrar/registrar-egresado.component.css', '../gestion.css'],
})
export class DirectorioComponent {
  private readonly fb = inject(FormBuilder);
  private readonly http = inject(HttpClient);
  private readonly route = inject(ActivatedRoute);

  readonly fechaHora = fechaHora;
  readonly estadosLaborales = Object.entries(ESTADOS_LABORALES);
  readonly estadosPerfil = Object.entries(ESTADOS_PERFIL);

  readonly especialidades = inject(CatalogosService).especialidades;
  readonly egresados = signal<EgresadoFila[]>([]);
  readonly total = signal(0);
  readonly pagina = signal(1);
  readonly totalPaginas = signal(1);
  readonly seleccionado = signal<EgresadoDetalle | null>(null);
  readonly historial = signal<Movimiento[]>([]);
  readonly guardando = signal(false);
  readonly enviandoAcceso = signal(false);
  readonly mensajeOk = signal<string | null>(null);
  readonly error = signal<string | null>(null);

  readonly filtros = this.fb.nonNullable.group({
    busqueda: [''],
    id_especialidad: [''],
    estado_laboral: [''],
    estado_perfil: [''],
    anio_egreso_desde: [''],
    anio_egreso_hasta: [''],
  });

  readonly form = this.fb.nonNullable.group({
    nombres: ['', Validators.required],
    apellido_paterno: ['', Validators.required],
    apellido_materno: [''],
    id_especialidad: [''],
    anio_ingreso: [''],
    anio_egreso: [''],
    ciudad_residencia: [''],
    estado_perfil: ['INCOMPLETO'],
  });

  constructor() {
    // El buscador de la barra superior llega como ?busqueda=…
    this.route.queryParamMap.subscribe((q) => {
      this.filtros.controls.busqueda.setValue(q.get('busqueda') ?? '');
      this.irA(1);
    });
  }

  nombre(e: { nombres: string; apellido_paterno: string; apellido_materno: string | null }): string {
    return [e.nombres, e.apellido_paterno, e.apellido_materno].filter(Boolean).join(' ');
  }

  situacion(s: Situacion | undefined | null): string {
    return s ? ESTADOS_LABORALES[s.estado_laboral] ?? s.estado_laboral : 'Sin datos';
  }

  actual(s: EgresadoDetalle): Situacion | undefined {
    return s.situaciones.find((x) => x.es_actual);
  }

  etiquetaPerfil(estado: string): string {
    return ESTADOS_PERFIL[estado] ?? estado;
  }

  buscar(): void {
    this.irA(1);
  }

  limpiarFiltros(): void {
    this.filtros.reset();
    this.irA(1);
  }

  irA(pagina: number): void {
    this.pagina.set(pagina);
    const params: Record<string, string | number> = { pagina, por_pagina: 20 };
    for (const [clave, valor] of Object.entries(this.filtros.getRawValue())) {
      if (String(valor).trim()) params[clave] = String(valor).trim();
    }
    this.http.get<{ total: number; total_paginas: number; datos: EgresadoFila[] }>(`${API_URL}/egresados`, { params }).subscribe({
      next: (r) => {
        this.egresados.set(r.datos);
        this.total.set(r.total);
        this.totalPaginas.set(Math.max(r.total_paginas, 1));
      },
      error: (err) => this.error.set(mensajeError(err, 'No fue posible cargar el directorio.')),
    });
  }

  abrir(id: number, conservarMensaje = false): void {
    if (!conservarMensaje) this.mensajeOk.set(null);
    this.error.set(null);
    this.http.get<EgresadoDetalle>(`${API_URL}/egresados/${id}`).subscribe({
      next: (e) => {
        this.seleccionado.set(e);
        this.form.reset({
          nombres: e.nombres,
          apellido_paterno: e.apellido_paterno,
          apellido_materno: e.apellido_materno ?? '',
          id_especialidad: e.id_especialidad ? String(e.id_especialidad) : '',
          anio_ingreso: e.anio_ingreso ? String(e.anio_ingreso) : '',
          anio_egreso: e.anio_egreso ? String(e.anio_egreso) : '',
          ciudad_residencia: e.ciudad_residencia ?? '',
          estado_perfil: e.estado_perfil,
        });
        this.cargarHistorial(id);
        setTimeout(() => document.getElementById('ficha')?.scrollIntoView({ behavior: 'smooth' }));
      },
      error: (err) => this.error.set(mensajeError(err, 'No fue posible abrir la ficha.')),
    });
  }

  cerrar(): void {
    this.seleccionado.set(null);
  }

  /** Genera una contraseña temporal nueva (o crea la cuenta si no tenía) y se la envía por correo. */
  enviarAcceso(s: EgresadoDetalle): void {
    const aviso = s.cuenta
      ? `Se generará una contraseña temporal nueva para ${this.nombre(s)} y se le enviará a ${s.cuenta.correo}. ` +
        'Su contraseña actual dejará de funcionar. ¿Continuar?'
      : `Se creará la cuenta de ${this.nombre(s)} con su correo principal y se le enviará una contraseña temporal. ¿Continuar?`;
    if (!confirm(aviso)) return;
    this.error.set(null);
    this.mensajeOk.set(null);
    this.enviandoAcceso.set(true);
    this.http
      .post<{ correo: string; correo_enviado: boolean; contrasena_temporal?: string }>(
        `${API_URL}/egresados/${s.id_egresado}/acceso`,
        {},
      )
      .subscribe({
        next: (r) => {
          this.enviandoAcceso.set(false);
          this.mensajeOk.set(
            r.correo_enviado
              ? `Le enviamos a ${r.correo} una contraseña temporal. Deberá cambiarla al ingresar.`
              : `No se pudo enviar el correo a ${r.correo}. Entrégale esta contraseña temporal: ` +
                `${r.contrasena_temporal} (usuario: su RUT o correo).`,
          );
          this.abrir(s.id_egresado, true);
        },
        error: (err) => {
          this.enviandoAcceso.set(false);
          this.error.set(mensajeError(err, 'No fue posible enviar la contraseña temporal.'));
        },
      });
  }

  guardar(): void {
    const s = this.seleccionado();
    if (!s) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    const datos = {
      nombres: v.nombres,
      apellido_paterno: v.apellido_paterno,
      apellido_materno: v.apellido_materno || undefined,
      id_especialidad: v.id_especialidad ? Number(v.id_especialidad) : undefined,
      anio_ingreso: v.anio_ingreso ? Number(v.anio_ingreso) : undefined,
      anio_egreso: v.anio_egreso ? Number(v.anio_egreso) : undefined,
      ciudad_residencia: v.ciudad_residencia || undefined,
      estado_perfil: v.estado_perfil,
    };
    this.guardando.set(true);
    this.http.patch(`${API_URL}/egresados/${s.id_egresado}`, datos).subscribe({
      next: () => {
        this.guardando.set(false);
        this.mensajeOk.set(`Datos de ${v.nombres} ${v.apellido_paterno} actualizados.`);
        this.abrir(s.id_egresado, true);
        this.irA(this.pagina());
      },
      error: (err) => {
        this.guardando.set(false);
        this.error.set(mensajeError(err, 'No fue posible guardar los cambios.'));
      },
    });
  }

  private cargarHistorial(id: number): void {
    this.http.get<Movimiento[]>(`${API_URL}/egresados/${id}/historial`).subscribe({
      next: (h) => this.historial.set(h),
      error: () => this.historial.set([]),
    });
  }
}
