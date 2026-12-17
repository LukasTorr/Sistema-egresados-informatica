import { Component, Input, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';

@Component({
  selector: 'app-selector-ciudad',
  standalone: true,
  imports: [ReactiveFormsModule],
  template: `
    <div class="field-ciudad">
      <label [for]="inputId">Ciudad de residencia</label>
      @if (!otra.value) {
        <span class="ayuda">¿Tu ciudad no aparece?
          <button type="button" class="enlace" (click)="cambiarModo(true)">Ingresar otra localidad</button>
        </span>
        <div class="buscador">
          <input [id]="inputId" type="text" [formControl]="ciudad" placeholder="Escribe para buscar"
            autocomplete="off" role="combobox" aria-autocomplete="list" [attr.aria-controls]="inputId + '-opciones'"
            [attr.aria-expanded]="abierto()"
            [attr.aria-activedescendant]="abierto() && activa() >= 0 ? inputId + '-opcion-' + activa() : null"
            (focus)="abrir()" (input)="abrir()" (blur)="cerrar()" (keydown)="navegar($event)" />
          @if (abierto()) {
            <div [id]="inputId + '-opciones'" class="sugerencias" role="listbox" aria-label="Ciudades"
              (scroll)="mostrarMas($event)">
              @if (cargando) {
                <p class="vacio">Cargando ciudades…</p>
              } @else if (!paisSeleccionado) {
                <p class="vacio">Selecciona un país primero.</p>
              } @else {
                @for (opcion of opcionesVisibles(); track opcion; let i = $index) {
                  <button type="button" class="sugerencia" role="option" [id]="inputId + '-opcion-' + i"
                    [attr.aria-selected]="activa() === i" [class.activa]="activa() === i"
                    (pointerdown)="$event.preventDefault()" (click)="seleccionar(opcion)">{{ opcion }}</button>
                } @empty {
                  <p class="vacio">No se encontraron ciudades.</p>
                }
              }
            </div>
          }
        </div>
      } @else {
        <input [id]="inputId" type="text" [formControl]="ciudad" maxlength="100"
          placeholder="Escribe el nombre de la localidad" />
        <span class="ayuda">La localidad quedará pendiente de revisión.
          <button type="button" class="enlace" (click)="cambiarModo(false)">Elegir de la lista</button>
        </span>
      }
    </div>
  `,
  styles: [`
    :host { display: block; min-width: 0; }
    .field-ciudad { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
    label { font-size: 0.75rem; font-weight: 600; color: var(--p-ink); }
    input {
      box-sizing: border-box; width: 100%; min-width: 0; height: 38px; padding: 0 12px;
      border: 1px solid var(--p-border-strong); border-radius: 6px; font: inherit;
      font-size: 0.82rem; color: var(--p-ink); background: var(--p-surface);
    }
    input::placeholder { color: var(--p-placeholder); }
    input:focus { outline: 2px solid #1f4e8c; outline-offset: 0; border-color: var(--p-link); }
    .buscador { position: relative; }
    .sugerencias {
      position: absolute; z-index: 20; top: calc(100% + 4px); left: 0; right: 0;
      max-height: 220px; overflow-y: auto; padding: 4px;
      border: 1px solid var(--p-border-strong); border-radius: 8px;
      background: var(--p-surface); box-shadow: 0 8px 20px rgba(0, 0, 0, 0.2);
    }
    .sugerencia {
      display: block; width: 100%; padding: 9px 10px; border: 0; border-radius: 5px;
      background: transparent; color: var(--p-ink); font: inherit; font-size: 0.82rem;
      text-align: left; cursor: pointer;
    }
    .sugerencia:hover, .sugerencia.activa { background: var(--p-surface-2); }
    .vacio { margin: 0; padding: 10px; color: var(--p-muted); font-size: 0.8rem; }
    .ayuda { color: var(--p-muted); font-size: 0.75rem; line-height: 1.4; }
    .enlace {
      padding: 0; border: 0; background: transparent; color: var(--p-link); font: inherit;
      font-weight: 600; text-align: left; text-decoration: underline; cursor: pointer;
    }
  `],
})
export class SelectorCiudadComponent {
  @Input({ required: true }) inputId!: string;
  @Input({ required: true }) ciudad!: FormControl<string>;
  @Input({ required: true }) otra!: FormControl<boolean>;
  @Input({ required: true }) ciudades: string[] = [];
  @Input() paisSeleccionado = false;
  @Input() cargando = false;

  readonly abierto = signal(false);
  readonly activa = signal(-1);
  readonly limite = signal(200);

  private normalizar(texto: string): string {
    return texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
  }

  opciones(): string[] {
    const texto = this.normalizar(this.ciudad.value);
    return this.ciudades.filter((valor) => this.normalizar(valor).includes(texto));
  }

  opcionesVisibles(): string[] {
    return this.opciones().slice(0, this.limite());
  }

  abrir(): void {
    this.abierto.set(true);
    this.activa.set(-1);
    this.limite.set(200);
  }

  cerrar(): void {
    this.abierto.set(false);
    this.activa.set(-1);
  }

  seleccionar(valor: string): void {
    this.ciudad.setValue(valor);
    this.ciudad.markAsDirty();
    this.cerrar();
  }

  cambiarModo(valor: boolean): void {
    this.otra.setValue(valor);
    this.otra.markAsDirty();
    this.cerrar();
  }

  mostrarMas(evento: Event): void {
    const contenedor = evento.target;
    if (contenedor instanceof HTMLElement && contenedor.scrollHeight - contenedor.scrollTop - contenedor.clientHeight < 60) {
      this.limite.update((limite) => limite + 200);
    }
  }

  navegar(evento: KeyboardEvent): void {
    if (evento.key === 'Escape') {
      this.cerrar();
      return;
    }
    if (evento.key !== 'ArrowDown' && evento.key !== 'ArrowUp' && evento.key !== 'Enter') return;
    if (evento.key === 'Enter' && !this.abierto()) return;
    const opciones = this.opciones();
    if (evento.key === 'Enter') {
      evento.preventDefault();
      const seleccion = opciones[this.activa() < 0 ? 0 : this.activa()];
      if (seleccion && this.paisSeleccionado && !this.cargando) this.seleccionar(seleccion);
      return;
    }
    evento.preventDefault();
    this.abierto.set(true);
    if (!opciones.length || !this.paisSeleccionado || this.cargando) return;
    const paso = evento.key === 'ArrowDown' ? 1 : -1;
    const actual = this.activa();
    this.activa.set(actual < 0 ? (paso > 0 ? 0 : opciones.length - 1) : (actual + paso + opciones.length) % opciones.length);
    if (this.activa() >= this.limite()) this.limite.set(this.activa() + 200);
    setTimeout(() => document.getElementById(`${this.inputId}-opcion-${this.activa()}`)?.scrollIntoView({ block: 'nearest' }));
  }
}
