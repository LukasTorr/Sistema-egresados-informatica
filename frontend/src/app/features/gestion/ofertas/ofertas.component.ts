import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';

import { API_URL, mensajeError } from '../../../core/api';
import { fechaHora } from '../actividades/actividades.model';
import {
  ORIGENES_OFERTA,
  Oferta,
  PaginaOfertas,
  TIPOS_OFERTA,
  etiquetaTipoOferta,
  fechaPlazo,
} from './ofertas.model';

function hoyIso(): string {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

/** Sin intermediarios: se necesita un enlace o un correo para postular. */
function contactoRequerido(group: AbstractControl): ValidationErrors | null {
  return group.get('url_postulacion')?.value || group.get('correo_contacto')?.value ? null : { sinContacto: true };
}

/** HU-05: el personal publica oportunidades de práctica y trabajo. */
@Component({
  selector: 'app-ofertas',
  standalone: true,
  imports: [ReactiveFormsModule],
  template: `
    <header class="head head--fila">
      <div>
        <h1 class="head__title">Ofertas laborales</h1>
        <p class="head__subtitle">Publica oportunidades de práctica y trabajo para los egresados</p>
      </div>
      <button type="button" class="btn btn--primary" (click)="alternarFormulario()">
        {{ mostrarFormulario() ? 'Cerrar formulario' : '+ Publicar oferta' }}
      </button>
    </header>

    @if (mensajeOk()) {
      <div class="alert alert--ok" role="status">{{ mensajeOk() }}</div>
    }
    @if (error()) {
      <div class="alert alert--error" role="alert">{{ error() }}</div>
    }

    @if (mostrarFormulario()) {
      <form [formGroup]="form" (ngSubmit)="guardar()" novalidate>
        <section class="card">
          <h2 class="card__title">{{ editando() ? 'Editar oferta' : 'Nueva oferta' }}</h2>
          <div class="row row--2">
            <div class="field" [class.field--error]="invalido('titulo')">
              <label for="titulo">Cargo o título *</label>
              <input id="titulo" type="text" formControlName="titulo" maxlength="150" placeholder="Ej: Práctica profesional en desarrollo web" />
              @if (invalido('titulo')) { <span class="field__hint field__hint--error">Campo obligatorio</span> }
            </div>
            <div class="field" [class.field--error]="invalido('empresa')">
              <label for="empresa">Empresa *</label>
              <input id="empresa" type="text" formControlName="empresa" maxlength="150" />
              @if (invalido('empresa')) { <span class="field__hint field__hint--error">Campo obligatorio</span> }
            </div>
          </div>

          <div class="row row--3">
            <div class="field">
              <label for="tipo">Tipo *</label>
              <select id="tipo" formControlName="tipo">
                @for (t of tipos; track t.valor) { <option [value]="t.valor">{{ t.etiqueta }}</option> }
              </select>
            </div>
            <div class="field" [class.field--error]="invalido('fecha_cierre')">
              <label for="fecha_cierre">Plazo para postular *</label>
              <input id="fecha_cierre" type="date" formControlName="fecha_cierre" [min]="hoy" />
              @if (invalido('fecha_cierre')) { <span class="field__hint field__hint--error">Indica el plazo</span> }
            </div>
            <div class="field">
              <label for="ubicacion">Ubicación / modalidad</label>
              <input id="ubicacion" type="text" formControlName="ubicacion" placeholder="Ej: Arica, híbrido" />
            </div>
          </div>

          <div class="field" [class.field--error]="invalido('requisitos')">
            <label for="requisitos">Requisitos *</label>
            <textarea id="requisitos" rows="3" formControlName="requisitos" placeholder="Conocimientos, experiencia, especialidad, disponibilidad…"></textarea>
            @if (invalido('requisitos')) { <span class="field__hint field__hint--error">Campo obligatorio</span> }
          </div>

          <div class="field">
            <label for="descripcion">Descripción</label>
            <textarea id="descripcion" rows="3" formControlName="descripcion" placeholder="Funciones, beneficios, renta, horario…"></textarea>
          </div>

          <div class="row row--3">
            <div class="field" [class.field--error]="sinContacto()">
              <label for="url">Enlace para postular</label>
              <input id="url" type="url" formControlName="url_postulacion" placeholder="https://…" />
            </div>
            <div class="field" [class.field--error]="sinContacto() || invalido('correo_contacto')">
              <label for="correo">Correo de contacto</label>
              <input id="correo" type="email" formControlName="correo_contacto" placeholder="rrhh@empresa.cl" />
            </div>
            <div class="field">
              <label for="origen">Origen</label>
              <select id="origen" formControlName="origen">
                @for (o of origenes; track o.valor) { <option [value]="o.valor">{{ o.etiqueta }}</option> }
              </select>
            </div>
          </div>
          @if (sinContacto()) {
            <span class="field__hint field__hint--error">Indica un enlace o un correo para que los egresados postulen directamente.</span>
          }

          <div class="field">
            <label for="imagen_oferta">Afiche o imagen (JPG, PNG o WEBP; máximo 5 MB)</label>
            <input id="imagen_oferta" type="file" accept="image/jpeg,image/png,image/webp" (change)="seleccionarImagen($event)" />
            @if (previsualizacion()) {
              <img class="afiche-preview" [src]="previsualizacion()" [alt]="'Vista previa del afiche de ' + form.controls.titulo.value" />
            }
            @if (editando() && imagenActual()) {
              <button type="button" class="btn-tabla btn-tabla--peligro" (click)="eliminarAfiche()">Eliminar afiche actual</button>
            }
          </div>

          @if (!editando()) {
            <div class="field">
              <label class="notificacion-check">
                <input type="checkbox" formControlName="notificar" />
                <span class="notificacion-check__texto">Notificar a los egresados al publicar</span>
              </label>
              @if (form.controls.notificar.value) {
                <label for="mensaje_notificacion">Mensaje de notificación</label>
                <textarea id="mensaje_notificacion" rows="3" formControlName="mensaje_notificacion"
                  placeholder="Si se deja vacío, se usará la descripción o el título de la oferta."></textarea>
              }
            </div>
          }

          <div class="acciones">
            @if (editando()) {
              <button type="button" class="btn btn--outline" (click)="cancelarEdicion()">Cancelar</button>
            }
            <button type="submit" class="btn btn--primary" [disabled]="enviando()">
              {{ enviando() ? 'Guardando…' : editando() ? 'Guardar cambios' : 'Publicar oferta' }}
            </button>
          </div>
        </section>
      </form>
    }

    <section class="card">
      <div class="head--fila">
        <h2 class="card__title">Ofertas publicadas</h2>
        <div class="filtros">
          <input type="search" placeholder="Buscar cargo o empresa…" [value]="busqueda()" (keydown.enter)="buscar($any($event.target).value)" (search)="buscar($any($event.target).value)" />
          <label class="check-inline">
            <input type="checkbox" [checked]="todas()" (change)="verTodas($any($event.target).checked)" />
            Incluir cerradas y vencidas
          </label>
        </div>
      </div>
      <div class="tabla-wrap">
        <table class="tabla">
          <thead>
            <tr>
              <th>Oferta</th>
              <th>Tipo</th>
              <th>Plazo</th>
              <th>Publicada</th>
              <th>Estado</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (o of ofertas(); track o.id_oferta) {
              <tr>
                <td>
                  <strong>{{ o.titulo }}</strong><br />
                  <span class="texto-suave">{{ o.empresa }}@if (o.ubicacion) { · {{ o.ubicacion }} }</span>
                </td>
                <td>{{ etiquetaTipo(o.tipo) }}</td>
                <td>{{ fechaPlazo(o.fecha_cierre) }}</td>
                <td>{{ fechaHora(o.fecha_publicacion) }}</td>
                <td>
                  @if (o.vigente) { <span class="estado">Visible</span> }
                  @else if (!o.activa) { <span class="estado estado--off">Cerrada</span> }
                  @else { <span class="estado estado--pendiente">Vencida</span> }
                </td>
                <td class="tabla__accion">
                  <button type="button" class="btn-tabla" (click)="editar(o)">Editar</button>
                  <button type="button" class="btn-tabla" (click)="alternarActiva(o)">{{ o.activa ? 'Cerrar' : 'Reabrir' }}</button>
                  @if (confirmandoEliminar() === o.id_oferta) {
                    <button type="button" class="btn-tabla btn-tabla--peligro" (click)="eliminar(o)">¿Eliminar?</button>
                  } @else {
                    <button type="button" class="btn-tabla btn-tabla--peligro" (click)="confirmandoEliminar.set(o.id_oferta)">Eliminar</button>
                  }
                </td>
              </tr>
            } @empty {
              <tr><td colspan="6" class="tabla__vacia">No hay ofertas {{ todas() ? '' : 'vigentes' }}.</td></tr>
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
  `,
  styles: [
    `
      .filtros { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; }
      .filtros input[type='search'] {
        height: 36px; padding: 0 12px; border: 1.5px solid var(--p-border-strong); border-radius: 8px;
        background: var(--p-surface); color: var(--p-ink); min-width: 220px;
      }
      .check-inline { display: flex; gap: 6px; align-items: center; font-size: 0.85rem; color: var(--p-muted); }
      .notificacion-check {
        display: flex; align-items: center; gap: 8px; width: 100%; min-width: 0; flex-wrap: wrap;
        color: var(--p-ink); font-size: 0.84rem; line-height: 1.4;
      }
      .notificacion-check input[type='checkbox'] {
        flex: 0 0 18px; width: 18px; min-width: 18px; height: 18px; margin: 0; padding: 0;
      }
      .notificacion-check__texto { flex: 1 1 200px; min-width: 0; overflow-wrap: anywhere; }
      .afiche-preview { display: block; max-width: min(100%, 560px); max-height: 320px; object-fit: contain; margin-top: 10px; border-radius: 8px; }
      .paginacion { display: flex; gap: 12px; align-items: center; justify-content: flex-end; margin-top: 12px; }
    `,
  ],
  styleUrls: ['../../secretaria/registrar/registrar-egresado.component.css', '../gestion.css'],
})
export class OfertasComponent {
  private readonly fb = inject(FormBuilder);
  private readonly http = inject(HttpClient);

  readonly tipos = TIPOS_OFERTA;
  readonly origenes = ORIGENES_OFERTA;
  readonly etiquetaTipo = etiquetaTipoOferta;
  readonly fechaPlazo = fechaPlazo;
  readonly fechaHora = fechaHora;
  readonly hoy = hoyIso();

  readonly ofertas = signal<Oferta[]>([]);
  readonly pagina = signal(1);
  readonly totalPaginas = signal(1);
  readonly busqueda = signal('');
  readonly todas = signal(false);

  readonly mostrarFormulario = signal(false);
  readonly editando = signal<number | null>(null);
  readonly confirmandoEliminar = signal<number | null>(null);
  readonly enviando = signal(false);
  readonly intentoFallido = signal(false);
  readonly mensajeOk = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly previsualizacion = signal<string | null>(null);
  readonly imagenActual = signal(false);
  private readonly archivoImagen = signal<File | null>(null);

  readonly form = this.fb.nonNullable.group(
    {
      titulo: ['', [Validators.required, Validators.maxLength(150)]],
      empresa: ['', [Validators.required, Validators.maxLength(150)]],
      tipo: ['PRACTICA', Validators.required],
      origen: ['EMPRESA'],
      fecha_cierre: ['', Validators.required],
      ubicacion: [''],
      requisitos: ['', Validators.required],
      descripcion: [''],
      url_postulacion: [''],
      correo_contacto: ['', Validators.email],
      notificar: [false],
      mensaje_notificacion: [''],
    },
    { validators: contactoRequerido },
  );

  constructor() {
    this.cargar();
  }

  invalido(campo: keyof typeof this.form.controls): boolean {
    const c = this.form.controls[campo];
    return c.invalid && (c.touched || this.intentoFallido());
  }

  sinContacto(): boolean {
    return !!this.form.errors?.['sinContacto'] && this.intentoFallido();
  }

  alternarFormulario(): void {
    if (this.mostrarFormulario()) {
      this.cancelarEdicion();
    } else {
      this.mostrarFormulario.set(true);
    }
  }

  editar(o: Oferta): void {
    this.limpiarPrevisualizacion();
    this.editando.set(o.id_oferta);
    this.mostrarFormulario.set(true);
    this.imagenActual.set(!!o.imagen_archivo);
    this.previsualizacion.set(o.imagen_archivo ? `${API_URL}/ofertas/${o.id_oferta}/imagen` : null);
    this.form.reset({
      titulo: o.titulo,
      empresa: o.empresa,
      tipo: o.tipo,
      origen: o.origen,
      fecha_cierre: o.fecha_cierre?.slice(0, 10) ?? '',
      ubicacion: o.ubicacion ?? '',
      requisitos: o.requisitos ?? '',
      descripcion: o.descripcion ?? '',
      url_postulacion: o.url_postulacion ?? '',
      correo_contacto: o.correo_contacto ?? '',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  cancelarEdicion(): void {
    this.limpiarPrevisualizacion();
    this.editando.set(null);
    this.mostrarFormulario.set(false);
    this.imagenActual.set(false);
    this.intentoFallido.set(false);
    this.form.reset();
  }

  guardar(): void {
    this.limpiar();
    if (this.form.invalid) {
      this.intentoFallido.set(true);
      return;
    }
    const v = this.form.getRawValue();
    const datos = {
      ...v,
      ubicacion: v.ubicacion || undefined,
      descripcion: v.descripcion || undefined,
      url_postulacion: v.url_postulacion || undefined,
      correo_contacto: v.correo_contacto || undefined,
    };
    const id = this.editando();
    const peticion = id
      ? this.http.patch<Oferta>(`${API_URL}/ofertas/${id}`, datos)
      : this.http.post<Oferta>(`${API_URL}/ofertas`, datos);
    this.enviando.set(true);
    peticion.subscribe({
      next: (o) => {
        const archivo = this.archivoImagen();
        if (!archivo) {
          this.finalizarGuardado(o, id, v.notificar);
          return;
        }
        const datosImagen = new FormData();
        datosImagen.append('archivo', archivo);
        this.http.post(`${API_URL}/ofertas/${o.id_oferta}/imagen`, datosImagen).subscribe({
          next: () => this.finalizarGuardado(o, id, v.notificar),
          error: (err) => {
            this.enviando.set(false);
            this.error.set(
              `La oferta se guardó${v.notificar && !id ? ' y se notificó' : ''}, pero no se pudo guardar el afiche: ${mensajeError(err, 'error de carga')}`,
            );
            this.cancelarEdicion();
            this.cargar();
          },
        });
      },
      error: (err) => {
        this.enviando.set(false);
        this.error.set(mensajeError(err, 'No fue posible guardar la oferta.'));
      },
    });
  }

  alternarActiva(o: Oferta): void {
    this.limpiar();
    this.http.patch(`${API_URL}/ofertas/${o.id_oferta}`, { activa: !o.activa }).subscribe({
      next: () => {
        this.mensajeOk.set(o.activa ? 'Oferta cerrada: los egresados ya no la ven.' : 'Oferta reabierta.');
        this.cargar();
      },
      error: (err) => this.error.set(mensajeError(err, 'No fue posible actualizar la oferta.')),
    });
  }

  eliminar(o: Oferta): void {
    this.limpiar();
    this.confirmandoEliminar.set(null);
    this.http.delete(`${API_URL}/ofertas/${o.id_oferta}`).subscribe({
      next: () => {
        this.mensajeOk.set('Oferta eliminada.');
        this.cargar();
      },
      error: (err) => this.error.set(mensajeError(err, 'No fue posible eliminar la oferta.')),
    });
  }

  seleccionarImagen(evento: Event): void {
    const input = evento.target as HTMLInputElement;
    const archivo = input.files?.[0];
    if (!archivo) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(archivo.type) || archivo.size > 5 * 1024 * 1024) {
      this.error.set('El afiche debe ser JPG, PNG o WEBP y no superar 5 MB.');
      input.value = '';
      return;
    }
    this.limpiarPrevisualizacion();
    this.archivoImagen.set(archivo);
    this.previsualizacion.set(URL.createObjectURL(archivo));
    this.error.set(null);
  }

  eliminarAfiche(): void {
    const id = this.editando();
    if (!id) return;
    this.http.delete(`${API_URL}/ofertas/${id}/imagen`).subscribe({
      next: () => {
        this.imagenActual.set(false);
        if (!this.archivoImagen()) this.previsualizacion.set(null);
        this.mensajeOk.set('Afiche eliminado.');
        this.cargar();
      },
      error: (err) => this.error.set(mensajeError(err, 'No fue posible eliminar el afiche.')),
    });
  }

  buscar(texto: string): void {
    this.busqueda.set(texto.trim());
    this.irA(1);
  }

  verTodas(valor: boolean): void {
    this.todas.set(valor);
    this.irA(1);
  }

  irA(pagina: number): void {
    this.pagina.set(pagina);
    this.cargar();
  }

  private limpiar(): void {
    this.mensajeOk.set(null);
    this.error.set(null);
  }

  private finalizarGuardado(o: Oferta, id: number | null, notificar: boolean): void {
    this.enviando.set(false);
    this.cancelarEdicion();
    this.mensajeOk.set(
      id
        ? 'Oferta actualizada.'
        : `Oferta «${o.titulo}» publicada.${notificar ? ' Se emitió una notificación a los egresados.' : ''}`,
    );
    this.cargar();
  }

  private limpiarPrevisualizacion(): void {
    const anterior = this.previsualizacion();
    if (anterior?.startsWith('blob:')) URL.revokeObjectURL(anterior);
    this.archivoImagen.set(null);
    this.previsualizacion.set(null);
  }

  private cargar(): void {
    const params: Record<string, string | number | boolean> = { pagina: this.pagina(), por_pagina: 20 };
    if (this.busqueda()) params['busqueda'] = this.busqueda();
    if (this.todas()) params['todas'] = true;
    this.http.get<PaginaOfertas>(`${API_URL}/ofertas`, { params }).subscribe({
      next: (r) => {
        this.ofertas.set(r.datos);
        this.totalPaginas.set(Math.max(r.total_paginas, 1));
      },
      error: (err) => this.error.set(mensajeError(err, 'No fue posible cargar las ofertas.')),
    });
  }
}
