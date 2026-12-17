import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { API_URL, mensajeError } from '../../../core/api';
import { CatalogosService, Carrera } from '../../../core/services/catalogos.service';
import { SelectorCiudadComponent } from '../../../shared/selector-ciudad/selector-ciudad.component';
import { OPCIONES_SEXO, SelectorComponent } from '../../../shared/selector/selector.component';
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
  anio_titulacion: number | null;
  estado_perfil: 'INCOMPLETO' | 'ACTIVO' | 'INACTIVO';
  carrera: Carrera | null;
  localidad_pendiente_revision: boolean;
  correos: { correo: string }[];
  telefonos: { telefono: string }[];
  situaciones: Situacion[];
}

interface EgresadoDetalle extends EgresadoFila {
  id_carrera: number | null;
  ciudad_residencia: string | null;
  pais_residencia: string | null;
  region_residencia: string | null;
  anio_ingreso: number | null;
  anio_egreso: number | null;
  sexo: 'HOMBRE' | 'MUJER' | null;
  fecha_nacimiento: string | null;
  fecha_titulacion: string | null;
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
  imports: [ReactiveFormsModule, RouterLink, SelectorCiudadComponent, SelectorComponent],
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
          <label for="carrera">Carrera</label>
          <app-selector inputId="carrera" nombre="carrera" [control]="filtros.controls.id_carrera"
            [opciones]="opcionesCarreras()" vacio="Todas" />
        </div>
        <div class="field">
          <label for="estado_laboral">Situación laboral</label>
          <app-selector inputId="estado_laboral" nombre="situación laboral" [control]="filtros.controls.estado_laboral"
            [opciones]="opcionesEstadosLaborales" vacio="Todas" />
        </div>
      </div>
      <div class="row row--4">
        <div class="field">
          <label for="desde">Titulación desde</label>
          <input id="desde" type="number" formControlName="anio_titulacion_desde" placeholder="Ej: 2015" />
        </div>
        <div class="field">
          <label for="localidad-pendiente">Localidad</label>
          <app-selector inputId="localidad-pendiente" nombre="localidad" [control]="filtros.controls.localidad_pendiente_revision"
            [opciones]="opcionesLocalidad" vacio="Todas" />
        </div>
        <div class="field">
          <label for="hasta">Titulación hasta</label>
          <input id="hasta" type="number" formControlName="anio_titulacion_hasta" placeholder="Ej: 2025" />
        </div>
        <div class="field">
          <label for="estado_perfil">Perfil</label>
          <app-selector inputId="estado_perfil" nombre="perfil" [control]="filtros.controls.estado_perfil"
            [opciones]="opcionesEstadosPerfil" vacio="Todos" />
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
            <tr><th>Egresado</th><th>RUT</th><th>Carrera</th><th>Titulación</th><th>Situación</th><th>Perfil</th><th></th></tr>
          </thead>
          <tbody>
            @for (e of egresados(); track e.id_egresado) {
              <tr [class.fila--activa]="seleccionado()?.id_egresado === e.id_egresado">
                <td>
                  <strong>{{ nombre(e) }}</strong><br />
                  <span class="texto-suave">{{ e.correos.length ? e.correos[0].correo : 'Sin correo' }}</span>
                </td>
                <td>{{ e.rut }}</td>
                <td>{{ e.carrera?.nombre ?? '—' }}</td>
                <td>{{ e.anio_titulacion ?? '—' }}</td>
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
              <label for="f-esp">Carrera</label>
              <app-selector inputId="f-esp" nombre="carrera" [control]="form.controls.id_carrera"
                [opciones]="opcionesCarreras()" vacio="Sin carrera" />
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
              <label for="f-tit">Año de titulación</label>
              <input id="f-tit" type="number" formControlName="anio_titulacion" />
            </div>
            <div class="field">
              <label for="f-perfil">Estado del perfil</label>
              <app-selector inputId="f-perfil" nombre="estado del perfil" [control]="form.controls.estado_perfil"
                [opciones]="opcionesEstadosPerfil" [permitirVacio]="false" />
            </div>
          </div>
          <div class="row row--3">
            <div class="field">
              <label for="f-sexo">Sexo</label>
              <app-selector inputId="f-sexo" nombre="sexo" [control]="form.controls.sexo"
                [opciones]="opcionesSexo" vacio="Sin informar" />
            </div>
            <div class="field">
              <label for="f-nacimiento">Fecha de nacimiento</label>
              <input id="f-nacimiento" type="date" formControlName="fecha_nacimiento" />
            </div>
            <div class="field">
              <label for="f-fecha-tit">Fecha de titulación</label>
              <input id="f-fecha-tit" type="date" formControlName="fecha_titulacion" />
            </div>
          </div>
          <div class="row row--2">
            <div class="field">
              <label for="f-pais">País de residencia</label>
              <app-selector inputId="f-pais" nombre="país" [control]="form.controls.pais_residencia"
                [opciones]="opcionesPaises()" vacio="Sin informar" [buscar]="true" (seleccionCambio)="cambiarPais()" />
            </div>
            <div class="field">
              <label for="f-region">Región / estado / provincia</label>
              <app-selector inputId="f-region" nombre="región" [control]="form.controls.region_residencia"
                [opciones]="opcionesRegiones()" vacio="Sin informar / no aparece" [buscar]="true" (seleccionCambio)="cambiarRegion()" />
            </div>
          </div>
          <div class="row row--2">
            <div class="field">
              <app-selector-ciudad inputId="f-ciudad" [ciudad]="form.controls.ciudad_residencia"
                [otra]="form.controls.localidad_otra" [ciudades]="ciudades()" [cargando]="cargandoCiudades()"
                [paisSeleccionado]="!!form.controls.pais_residencia.value" />
              @if (s.localidad_pendiente_revision) {
                <span class="estado estado--info">Localidad pendiente de revisión</span>
                <button type="button" class="btn-tabla" [disabled]="guardando()" (click)="aprobarLocalidad(s)">
                  Aprobar localidad
                </button>
              }
            </div>
          </div>
          <div class="acciones">
            <button type="submit" class="btn btn--primary" [disabled]="guardando() || form.pristine">
              {{ guardando() ? 'Guardando…' : 'Guardar cambios' }}
            </button>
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
  readonly opcionesSexo = OPCIONES_SEXO;
  readonly opcionesEstadosLaborales = this.estadosLaborales.map(([valor, etiqueta]) => ({ valor, etiqueta }));
  readonly opcionesEstadosPerfil = this.estadosPerfil.map(([valor, etiqueta]) => ({ valor, etiqueta }));
  readonly opcionesLocalidad = [{ valor: 'true', etiqueta: 'Pendiente de revisión' }];

  readonly carreras = inject(CatalogosService).carreras;
  readonly opcionesCarreras = computed(() => this.carreras().map((carrera) => ({ valor: String(carrera.id_carrera), etiqueta: carrera.nombre })));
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
  readonly paises = signal<{ codigo: string; nombre: string }[]>([]);
  readonly regiones = signal<{ codigo: string; nombre: string }[]>([]);
  readonly ciudades = signal<string[]>([]);
  readonly opcionesPaises = computed(() => this.paises().map((pais) => ({ valor: pais.codigo, etiqueta: pais.nombre })));
  readonly opcionesRegiones = computed(() => this.regiones().map((region) => ({ valor: region.codigo, etiqueta: region.nombre })));
  readonly cargandoCiudades = signal(false);

  readonly filtros = this.fb.nonNullable.group({
    busqueda: [''],
    id_carrera: [''],
    estado_laboral: [''],
    estado_perfil: [''],
    anio_titulacion_desde: [''],
    anio_titulacion_hasta: [''],
    localidad_pendiente_revision: [''],
  });

  readonly form = this.fb.nonNullable.group({
    nombres: ['', Validators.required],
    apellido_paterno: ['', Validators.required],
    apellido_materno: [''],
    sexo: [''],
    fecha_nacimiento: [''],
    fecha_titulacion: [''],
    id_carrera: [''],
    anio_ingreso: [''],
    anio_egreso: [''],
    anio_titulacion: [''],
    pais_residencia: [''],
    region_residencia: [''],
    ciudad_residencia: [''],
    localidad_otra: [false],
    estado_perfil: ['INCOMPLETO'],
  });

  constructor() {
    this.http.get<{ codigo: string; nombre: string }[]>(`${API_URL}/ubicaciones/paises`).subscribe({
      next: (paises) => this.paises.set(paises),
      error: (err) => this.error.set(mensajeError(err, 'No fue posible cargar los países.')),
    });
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
          sexo: e.sexo ?? '',
          fecha_nacimiento: e.fecha_nacimiento?.slice(0, 10) ?? '',
          fecha_titulacion: e.fecha_titulacion?.slice(0, 10) ?? '',
          id_carrera: e.id_carrera ? String(e.id_carrera) : '',
          anio_ingreso: e.anio_ingreso ? String(e.anio_ingreso) : '',
          anio_egreso: e.anio_egreso ? String(e.anio_egreso) : '',
          anio_titulacion: e.anio_titulacion ? String(e.anio_titulacion) : '',
          pais_residencia: e.pais_residencia ?? '',
          region_residencia: e.region_residencia ?? '',
          ciudad_residencia: e.ciudad_residencia ?? '',
          localidad_otra: false,
          estado_perfil: e.estado_perfil,
        });
        this.cargarRegiones(e.pais_residencia ?? '');
        this.cargarCiudades(e.pais_residencia ?? '');
        this.cargarHistorial(id);
        setTimeout(() => document.getElementById('ficha')?.scrollIntoView({ behavior: 'smooth' }));
      },
      error: (err) => this.error.set(mensajeError(err, 'No fue posible abrir la ficha.')),
    });
  }

  cerrar(): void {
    this.seleccionado.set(null);
  }

  cambiarPais(): void {
    const pais = this.form.controls.pais_residencia.value;
    this.form.patchValue({ region_residencia: '', ciudad_residencia: '', localidad_otra: false });
    this.cargarRegiones(pais);
    this.cargarCiudades(pais);
  }

  cambiarRegion(): void {
    this.form.patchValue({ ciudad_residencia: '', localidad_otra: false });
    this.cargarCiudades(this.form.controls.pais_residencia.value);
  }

  private cargarRegiones(pais: string): void {
    this.regiones.set([]);
    if (!pais) return;
    this.http.get<{ codigo: string; nombre: string }[]>(`${API_URL}/ubicaciones/regiones`, { params: { pais } }).subscribe({
      next: (regiones) => {
        if (this.form.controls.pais_residencia.value === pais) this.regiones.set(regiones);
      },
      error: (err) => {
        if (this.form.controls.pais_residencia.value === pais) this.error.set(mensajeError(err, 'No fue posible cargar las regiones.'));
      },
    });
  }

  private cargarCiudades(pais: string): void {
    this.ciudades.set([]);
    if (!pais) {
      this.cargandoCiudades.set(false);
      return;
    }
    this.cargandoCiudades.set(true);
    const region = this.form.controls.region_residencia.value;
    this.http.get<string[]>(`${API_URL}/ubicaciones/ciudades`, { params: { pais, ...(region ? { region } : {}) } }).subscribe({
      next: (ciudades) => {
        if (this.form.controls.pais_residencia.value === pais && this.form.controls.region_residencia.value === region) {
          this.ciudades.set(ciudades);
          this.cargandoCiudades.set(false);
        }
      },
      error: (err) => {
        if (this.form.controls.pais_residencia.value === pais && this.form.controls.region_residencia.value === region) {
          this.cargandoCiudades.set(false);
          this.error.set(mensajeError(err, 'No fue posible cargar las ciudades.'));
        }
      },
    });
  }

  aprobarLocalidad(s: EgresadoDetalle): void {
    if (!s.pais_residencia || !s.ciudad_residencia) {
      this.error.set('La localidad pendiente no tiene país o ciudad.');
      return;
    }
    if (!confirm(`¿Aprobar la localidad ${s.ciudad_residencia} para el país ${s.pais_residencia}?`)) return;
    this.error.set(null);
    this.guardando.set(true);
    this.http.patch(`${API_URL}/egresados/${s.id_egresado}/localidad/aprobar`, {
      pais_residencia: s.pais_residencia,
      region_residencia: s.region_residencia,
      ciudad_residencia: s.ciudad_residencia,
    }).subscribe({
      next: () => {
        this.guardando.set(false);
        this.mensajeOk.set('Localidad aprobada.');
        this.irA(this.pagina());
        this.abrir(s.id_egresado, true);
      },
      error: (err) => {
        this.guardando.set(false);
        this.error.set(mensajeError(err, 'No fue posible aprobar la localidad.'));
      },
    });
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
    if (v.localidad_otra && !v.ciudad_residencia.trim()) {
      this.error.set('Escribe el nombre de la otra localidad.');
      return;
    }
    if (s.pais_residencia && !v.pais_residencia) {
      this.error.set('Selecciona un país de residencia.');
      return;
    }
    const datos = {
      nombres: v.nombres,
      apellido_paterno: v.apellido_paterno,
      apellido_materno: v.apellido_materno || undefined,
      sexo: v.sexo || undefined,
      fecha_nacimiento: v.fecha_nacimiento || undefined,
      fecha_titulacion: v.fecha_titulacion || undefined,
      id_carrera: v.id_carrera ? Number(v.id_carrera) : undefined,
      anio_ingreso: v.anio_ingreso ? Number(v.anio_ingreso) : undefined,
      anio_egreso: v.anio_egreso ? Number(v.anio_egreso) : undefined,
      anio_titulacion: v.anio_titulacion ? Number(v.anio_titulacion) : undefined,
      pais_residencia: v.pais_residencia !== (s.pais_residencia ?? '') ? v.pais_residencia : undefined,
      region_residencia: v.region_residencia !== (s.region_residencia ?? '') ? (v.region_residencia || null) : undefined,
      ciudad_residencia: v.ciudad_residencia !== (s.ciudad_residencia ?? '') ||
        (this.form.controls.localidad_otra.dirty && v.localidad_otra !== s.localidad_pendiente_revision)
        ? v.ciudad_residencia : undefined,
      localidad_otra: v.localidad_otra,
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
