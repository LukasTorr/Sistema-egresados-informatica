import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { API_URL, mensajeError } from '../../../core/api';
import { Actividad, etiquetaTipo, fechaHora } from '../../gestion/actividades/actividades.model';

@Component({
  selector: 'app-mis-actividades',
  standalone: true,
  imports: [RouterLink],
  template: `
    <header class="head">
      <h1 class="head__title">Actividades</h1>
      <p class="head__subtitle">Encuentros de egresados, charlas y talleres del departamento</p>
    </header>

    @if (mensajeOk()) {
      <div class="alert alert--ok" role="status">{{ mensajeOk() }}</div>
    }
    @if (error()) {
      <div class="alert alert--error" role="alert">{{ error() }}</div>
    }

    <section class="card codigo-card">
      <div>
        <h2 class="card__title">¿Estás en una actividad?</h2>
        <p class="texto-suave">Ingresa el código que muestra el equipo del departamento y tu asistencia queda registrada.</p>
      </div>
      <form class="codigo-form" (submit)="$event.preventDefault(); registrarAsistencia(codigo)">
        <input
          #codigo
          type="text"
          maxlength="8"
          placeholder="Código"
          aria-label="Código de asistencia"
          autocomplete="off"
          (input)="codigo.value = codigo.value.toUpperCase()"
        />
        <button type="submit" class="btn btn--primary" [disabled]="registrando()">
          {{ registrando() ? 'Registrando…' : 'Registrar asistencia' }}
        </button>
      </form>
    </section>

    <h2 class="subtitulo">Próximas</h2>
    @for (a of proximas(); track a.id_actividad) {
      <article class="card actividad" [class.actividad--encuentro]="a.tipo === 'ENCUENTRO_EGRESADOS'">
        <div class="head--fila">
          <div>
            <p class="actividad__tipo">{{ etiquetaTipo(a.tipo) }}</p>
            <h3 class="card__title">{{ a.nombre }}</h3>
            <p class="texto-suave">
              {{ fechaHora(a.fecha_inicio) }}@if (a.lugar) { · {{ a.lugar }} }
              · {{ a.cupos_disponibles === null ? 'Sin límite de cupo' : a.cupos_disponibles + ' de ' + a.cupo + ' cupos disponibles' }}
            </p>
          </div>
          @if (a.asistio) {
            <span class="estado">Asistencia registrada</span>
          } @else if (a.inscrito) {
            <div class="acciones">
              <span class="estado">Inscrito/a</span>
              <button type="button" class="btn-tabla" (click)="cancelar(a)">Cancelar inscripción</button>
            </div>
          } @else if (a.cupos_disponibles === 0) {
            <span class="estado estado--off">Sin cupos</span>
          } @else {
            <button type="button" class="btn btn--primary" (click)="inscribirse(a)">Inscribirme</button>
          }
        </div>
        <p class="texto">{{ a.objetivo }}</p>
        @if (a.descripcion) { <p class="texto-suave">{{ a.descripcion }}</p> }
        @if (a.sesiones.length) {
          <ul class="sesiones">
            @for (sesion of a.sesiones; track sesion.id_sesion) {
              <li>
                <strong>{{ sesion.titulo }}</strong> · {{ fechaHora(sesion.fecha_inicio) }}
                @if (sesion.fecha_termino) { – {{ fechaHora(sesion.fecha_termino) }} }
                @if (sesion.lugar) { · {{ sesion.lugar }} }
                <span class="texto-suave">
                  · {{ sesion.asistio ? 'Asistencia registrada' : a.inscrito ? 'Sin asistencia registrada' : 'No inscrito/a' }}
                </span>
              </li>
            }
          </ul>
        }
        @if (a.encuestas.length) {
          <p class="texto-suave">
            Encuestas:
            @for (e of a.encuestas; track e.id_encuesta) {
              <a [routerLink]="['/egresado/encuestas', e.id_encuesta]">{{ e.titulo }}</a>{{ $last ? '' : ', ' }}
            }
          </p>
        }
      </article>
    } @empty {
      <p class="texto-suave">No hay actividades próximas por ahora.</p>
    }

    @if (pasadas().length) {
      <h2 class="subtitulo">Anteriores</h2>
      <section class="card">
        <div class="tabla-wrap">
          <table class="tabla">
            <thead>
              <tr><th>Actividad</th><th>Fecha</th><th>Tu participación</th><th>Encuestas</th></tr>
            </thead>
            <tbody>
              @for (a of pasadas(); track a.id_actividad) {
                <tr>
                  <td>
                    {{ a.nombre }}
                    @for (sesion of a.sesiones; track sesion.id_sesion) {
                      <div class="texto-suave">
                        {{ sesion.titulo }} · {{ fechaHora(sesion.fecha_inicio) }}
                        @if (sesion.fecha_termino) { – {{ fechaHora(sesion.fecha_termino) }} } ·
                        {{ sesion.asistio ? 'Asististe' : 'Sin asistencia registrada' }}
                      </div>
                    }
                  </td>
                  <td>{{ fechaHora(a.fecha_inicio) }}</td>
                  <td>
                    @if (a.asistio) { <span class="estado">Asististe</span> }
                    @else if (a.inscrito) { <span class="estado estado--pendiente">Inscrito/a</span> }
                    @else { — }
                  </td>
                  <td>
                    @for (e of a.encuestas; track e.id_encuesta) {
                      @if (e.modalidad === 'FORMS' && e.url_forms) {
                        <a [href]="e.url_forms" target="_blank" rel="noopener">{{ e.titulo }}</a>{{ $last ? '' : ', ' }}
                      } @else {
                        <a [routerLink]="['/egresado/encuestas', e.id_encuesta]">{{ e.titulo }}</a>{{ $last ? '' : ', ' }}
                      }
                    } @empty { — }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </section>
    }
  `,
  styles: [
    `
      .subtitulo { font-size: 1rem; font-weight: 700; color: var(--p-ink); margin: 18px 0 10px; }
      .actividad { margin-bottom: 12px; }
      .actividad--encuentro { border-left: 4px solid #eaa617; }
      .actividad__tipo { font-size: 0.7rem; text-transform: uppercase; letter-spacing: 0.06em; color: var(--p-muted); margin: 0 0 2px; }
      .sesiones { margin: 10px 0; padding-left: 20px; color: var(--p-ink); font-size: 0.86rem; }
      .sesiones li { margin: 4px 0; }
      .texto-suave a { color: var(--p-link); }
      .tabla a { color: var(--p-link); }
      .card.codigo-card { flex-direction: row; gap: 16px; align-items: center; justify-content: space-between; flex-wrap: wrap; }
      .codigo-form { display: flex; gap: 8px; }
      .codigo-form input {
        width: 130px; height: 40px; text-align: center; font-size: 1.1rem; font-weight: 700; letter-spacing: 0.2em;
        border: 1.5px solid var(--p-border-strong); border-radius: 8px; background: var(--p-surface); color: var(--p-ink);
        font-family: ui-monospace, Consolas, monospace;
      }
    `,
  ],
  styleUrls: ['../../secretaria/registrar/registrar-egresado.component.css', '../../gestion/gestion.css'],
})
export class MisActividadesComponent {
  private readonly http = inject(HttpClient);

  readonly etiquetaTipo = etiquetaTipo;
  readonly fechaHora = fechaHora;
  readonly actividades = signal<Actividad[]>([]);
  readonly mensajeOk = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly registrando = signal(false);

  private readonly esPasada = (a: Actividad) => new Date(a.fecha_termino ?? a.fecha_inicio) < new Date();
  readonly proximas = computed(() =>
    this.actividades()
      .filter((a) => !this.esPasada(a))
      .sort((a, b) => a.fecha_inicio.localeCompare(b.fecha_inicio)),
  );
  readonly pasadas = computed(() => this.actividades().filter(this.esPasada));

  constructor() {
    this.cargar();
  }

  /** HU-08: asistencia automática con el código de la actividad. */
  registrarAsistencia(input: HTMLInputElement): void {
    const codigo = input.value.trim().toUpperCase();
    this.mensajeOk.set(null);
    this.error.set(null);
    if (!/^[A-Z0-9]{6,8}$/.test(codigo)) {
      this.error.set('El código tiene entre 6 y 8 letras o números.');
      return;
    }
    this.registrando.set(true);
    this.http.post<{ mensaje: string }>(`${API_URL}/actividades/asistencia-codigo`, { codigo }).subscribe({
      next: (r) => {
        this.registrando.set(false);
        input.value = '';
        this.mensajeOk.set(`${r.mensaje}. ¡Gracias por participar!`);
        this.cargar();
      },
      error: (err) => {
        this.registrando.set(false);
        this.error.set(mensajeError(err, 'No fue posible registrar la asistencia.'));
      },
    });
  }

  inscribirse(a: Actividad): void {
    this.accion(this.http.post(`${API_URL}/actividades/${a.id_actividad}/inscripcion`, {}), `Te inscribiste en «${a.nombre}».`);
  }

  cancelar(a: Actividad): void {
    this.accion(this.http.delete(`${API_URL}/actividades/${a.id_actividad}/inscripcion`), 'Inscripción cancelada.');
  }

  private accion(peticion: ReturnType<HttpClient['post']>, ok: string): void {
    this.mensajeOk.set(null);
    this.error.set(null);
    peticion.subscribe({
      next: () => {
        this.mensajeOk.set(ok);
        this.cargar();
      },
      error: (err) => this.error.set(mensajeError(err, 'No fue posible completar la acción.')),
    });
  }

  private cargar(): void {
    this.http.get<Actividad[]>(`${API_URL}/actividades`).subscribe({
      next: (lista) => this.actividades.set(lista),
      error: (err) => this.error.set(mensajeError(err, 'No fue posible cargar las actividades.')),
    });
  }
}
