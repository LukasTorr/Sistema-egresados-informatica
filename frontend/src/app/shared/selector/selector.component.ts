import { Component, ElementRef, EventEmitter, Input, Output, ViewChild, signal } from '@angular/core';
import { FormControl } from '@angular/forms';

export interface OpcionSelector {
  valor: string;
  etiqueta: string;
}

export const OPCIONES_SEXO: OpcionSelector[] = [
  { valor: 'HOMBRE', etiqueta: 'Hombre' },
  { valor: 'MUJER', etiqueta: 'Mujer' },
];

@Component({
  selector: 'app-selector',
  standalone: true,
  template: `
    <div class="selector" (focusout)="alSalir($event)" (keydown)="navegar($event)">
      <button #activador type="button" class="activador" [class.invalido]="invalido" [id]="inputId" role="combobox"
        aria-haspopup="listbox" [attr.aria-expanded]="abierto()" [attr.aria-controls]="inputId + '-lista'"
        [attr.aria-activedescendant]="!buscar && abierto() && activa() >= 0 ? inputId + '-opcion-' + activa() : null"
        [disabled]="control.disabled" (click)="alternar()">
        <span>{{ etiquetaSeleccionada() }}</span><span class="flecha" aria-hidden="true">⌄</span>
      </button>
      @if (abierto()) {
        <div class="desplegable">
          @if (buscar) {
            <input #buscador type="text" class="busqueda" placeholder="Escribe para buscar"
              [attr.aria-label]="'Buscar ' + nombre" autocomplete="off" role="combobox"
              aria-autocomplete="list" aria-expanded="true" [attr.aria-controls]="inputId + '-lista'"
              [attr.aria-activedescendant]="activa() >= 0 ? inputId + '-opcion-' + activa() : null"
              (input)="filtrar(buscador.value)" />
          }
          <div class="lista" [id]="inputId + '-lista'" role="listbox" [attr.aria-label]="nombre">
            @for (opcion of opcionesFiltradas(); track opcion.valor; let i = $index) {
              <button type="button" role="option" tabindex="-1" class="opcion" [id]="inputId + '-opcion-' + i"
                [attr.aria-selected]="control.value === opcion.valor" [class.activa]="activa() === i"
                (pointerdown)="$event.preventDefault()" (click)="elegir(opcion)">{{ opcion.etiqueta }}</button>
            } @empty {
              <p class="vacio">No se encontraron opciones.</p>
            }
          </div>
        </div>
      }
    </div>
  `,
  styles: [`
    :host { display: block; min-width: 0; }
    .selector { position: relative; }
    .activador, .busqueda {
      box-sizing: border-box; width: 100%; min-width: 0; height: 38px; padding: 0 12px;
      border: 1px solid var(--p-border-strong); border-radius: 6px; background: var(--p-surface);
      color: var(--p-ink); font: inherit; font-size: 0.82rem;
    }
    .activador { display: flex; align-items: center; justify-content: space-between; gap: 8px; text-align: left; cursor: pointer; }
    .activador span:first-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .activador:focus, .busqueda:focus { outline: 2px solid #1f4e8c; outline-offset: 0; border-color: var(--p-link); }
    .activador:disabled { cursor: not-allowed; opacity: 0.6; }
    .activador.invalido { border-color: var(--p-danger); }
    .flecha { flex: none; font-size: 1rem; line-height: 1; }
    .desplegable {
      position: absolute; z-index: 20; top: calc(100% + 4px); left: 0; right: 0;
      padding: 4px; border: 1px solid var(--p-border-strong); border-radius: 8px;
      background: var(--p-surface); box-shadow: 0 8px 20px rgba(0, 0, 0, 0.2);
    }
    .busqueda { margin-bottom: 4px; }
    .busqueda::placeholder { color: var(--p-placeholder); }
    .lista { max-height: 220px; overflow-y: auto; }
    .opcion {
      display: block; width: 100%; padding: 9px 10px; border: 0; border-radius: 5px;
      background: transparent; color: var(--p-ink); font: inherit; font-size: 0.82rem;
      text-align: left; cursor: pointer;
    }
    .opcion:hover, .opcion.activa { background: var(--p-surface-2); }
    .vacio { margin: 0; padding: 10px; color: var(--p-muted); font-size: 0.8rem; }
  `],
})
export class SelectorComponent {
  @Input({ required: true }) inputId!: string;
  @Input({ required: true }) nombre!: string;
  @Input({ required: true }) control!: FormControl<string>;
  @Input({ required: true }) opciones: OpcionSelector[] = [];
  @Input() vacio = 'Seleccionar';
  @Input() permitirVacio = true;
  @Input() buscar = false;
  @Input() invalido = false;
  @Output() seleccionCambio = new EventEmitter<void>();
  @ViewChild('activador') private activador?: ElementRef<HTMLButtonElement>;
  @ViewChild('buscador') private buscador?: ElementRef<HTMLInputElement>;

  readonly abierto = signal(false);
  readonly activa = signal(-1);
  readonly busqueda = signal('');

  etiquetaSeleccionada(): string {
    return this.opciones.find((opcion) => opcion.valor === this.control.value)?.etiqueta ?? this.vacio;
  }

  opcionesFiltradas(): OpcionSelector[] {
    const texto = this.normalizar(this.busqueda());
    const opciones = this.permitirVacio ? [{ valor: '', etiqueta: this.vacio }, ...this.opciones] : this.opciones;
    return texto ? opciones.filter((opcion) => this.normalizar(opcion.etiqueta).includes(texto)) : opciones;
  }

  private normalizar(texto: string): string {
    return texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
  }

  alternar(): void {
    if (this.abierto()) {
      this.cerrar();
      return;
    }
    this.busqueda.set('');
    this.activa.set(-1);
    this.abierto.set(true);
    if (this.buscar) setTimeout(() => this.buscador?.nativeElement.focus());
  }

  filtrar(valor: string): void {
    this.busqueda.set(valor);
    this.activa.set(-1);
  }

  elegir(opcion: OpcionSelector): void {
    const cambio = this.control.value !== opcion.valor;
    if (cambio) {
      this.control.setValue(opcion.valor);
      this.control.markAsDirty();
      this.seleccionCambio.emit();
    }
    this.control.markAsTouched();
    this.cerrar();
    this.activador?.nativeElement.focus();
  }

  alSalir(evento: FocusEvent): void {
    const contenedor = evento.currentTarget;
    const siguiente = evento.relatedTarget;
    if (contenedor instanceof HTMLElement && siguiente instanceof Node && contenedor.contains(siguiente)) return;
    this.control.markAsTouched();
    this.cerrar();
  }

  cerrar(): void {
    this.abierto.set(false);
    this.activa.set(-1);
  }

  navegar(evento: KeyboardEvent): void {
    if (!this.abierto()) {
      if (evento.key === 'ArrowDown' || evento.key === 'ArrowUp') {
        evento.preventDefault();
        this.alternar();
      }
      return;
    }
    if (evento.key === 'Escape') {
      evento.preventDefault();
      this.cerrar();
      this.activador?.nativeElement.focus();
      return;
    }
    if (evento.key !== 'ArrowDown' && evento.key !== 'ArrowUp' && evento.key !== 'Enter') return;
    evento.preventDefault();
    const opciones = this.opcionesFiltradas();
    if (evento.key === 'Enter') {
      const opcion = opciones[this.activa() < 0 ? 0 : this.activa()];
      if (opcion) this.elegir(opcion);
      return;
    }
    if (!opciones.length) return;
    const paso = evento.key === 'ArrowDown' ? 1 : -1;
    const actual = this.activa();
    this.activa.set(actual < 0 ? (paso > 0 ? 0 : opciones.length - 1) : (actual + paso + opciones.length) % opciones.length);
    setTimeout(() => document.getElementById(`${this.inputId}-opcion-${this.activa()}`)?.scrollIntoView({ block: 'nearest' }));
  }
}
