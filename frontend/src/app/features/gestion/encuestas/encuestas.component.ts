import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormArray, FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { API_URL, mensajeError } from '../../../core/api';
import { Actividad, fechaHora } from '../actividades/actividades.model';

interface EncuestaFila {
  id_encuesta: number;
  titulo: string;
  modalidad: 'PLATAFORMA' | 'FORMS';
  url_forms: string | null;
  activa: boolean;
  fecha_cierre: string | null;
  fecha_creacion: string;
  disponible_para_responder: boolean;
  actividad: { id_actividad: number; nombre: string } | null;
  _count: { respuestas: number; preguntas: number };
}

export const TIPOS_PREGUNTA = [
  { valor: 'ESCALA', etiqueta: 'Escala 1 a 5' },
  { valor: 'SI_NO', etiqueta: 'Sí / No' },
  { valor: 'OPCION_MULTIPLE', etiqueta: 'Opción múltiple' },
  { valor: 'TEXTO', etiqueta: 'Texto libre' },
];

@Component({
  selector: 'app-encuestas',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './encuestas.component.html',
  styleUrls: ['../../secretaria/registrar/registrar-egresado.component.css', '../gestion.css', './encuestas.component.css'],
})
export class EncuestasComponent {
  private readonly fb = inject(FormBuilder);
  private readonly http = inject(HttpClient);
  private readonly route = inject(ActivatedRoute);

  readonly tiposPregunta = TIPOS_PREGUNTA;
  readonly fechaHora = fechaHora;

  readonly encuestas = signal<EncuestaFila[]>([]);
  readonly actividades = signal<Actividad[]>([]);
  readonly mostrarFormulario = signal(false);
  readonly enviando = signal(false);
  readonly intentoFallido = signal(false);
  readonly mensajeOk = signal<string | null>(null);
  readonly error = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group({
    titulo: ['', [Validators.required, Validators.maxLength(150)]],
    descripcion: [''],
    modalidad: ['PLATAFORMA' as 'PLATAFORMA' | 'FORMS'],
    url_forms: [''],
    id_actividad: [''],
    fecha_cierre: [''],
    notificar: [false],
    destinatarios_notificacion: ['TODOS' as 'TODOS' | 'ASISTENTES'],
    mensaje_notificacion: [''],
    preguntas: this.fb.array<FormGroup>([]),
  });

  get preguntas(): FormArray<FormGroup> {
    return this.form.controls.preguntas;
  }

  constructor() {
    this.cargar();
    this.http.get<Actividad[]>(`${API_URL}/actividades`).subscribe((a) => this.actividades.set(a));
    const actividad = this.route.snapshot.queryParamMap.get('actividad');
    if (actividad) {
      this.form.controls.id_actividad.setValue(actividad);
      this.mostrarFormulario.set(true);
    }
    this.agregarPregunta();
  }

  agregarPregunta(): void {
    this.preguntas.push(
      this.fb.nonNullable.group({
        enunciado: ['', Validators.required],
        tipo: ['ESCALA'],
        opciones: [''],
        obligatoria: [true],
      }),
    );
  }

  quitarPregunta(i: number): void {
    this.preguntas.removeAt(i);
  }

  invalido(campo: 'titulo' | 'url_forms'): boolean {
    const c = this.form.controls[campo];
    return c.invalid && (c.touched || this.intentoFallido());
  }

  crear(): void {
    this.mensajeOk.set(null);
    this.error.set(null);
    const v = this.form.getRawValue();
    const esForms = v.modalidad === 'FORMS';

    const errores: string[] = [];
    if (this.form.controls.titulo.invalid) errores.push('El título es obligatorio.');
    if (v.notificar && v.destinatarios_notificacion === 'ASISTENTES' && !v.id_actividad) {
      errores.push('Selecciona una actividad para notificar solo a sus asistentes.');
    }
    if (esForms && !/^https?:\/\/\S+$/.test(v.url_forms.trim())) errores.push('Pega el enlace de Google Forms (https://…).');
    if (!esForms) {
      if (!v.preguntas.length) errores.push('Agrega al menos una pregunta.');
      v.preguntas.forEach((p, i) => {
        if (!p['enunciado']?.trim()) errores.push(`Escribe el enunciado de la pregunta ${i + 1}.`);
        if (p['tipo'] === 'OPCION_MULTIPLE' && this.opciones(p['opciones']).length < 2) {
          errores.push(`La pregunta ${i + 1} necesita al menos 2 opciones (una por línea).`);
        }
      });
    }
    if (errores.length) {
      this.intentoFallido.set(true);
      this.error.set(errores.join(' '));
      return;
    }

    this.enviando.set(true);
    this.http
      .post<EncuestaFila>(`${API_URL}/encuestas`, {
        titulo: v.titulo,
        descripcion: v.descripcion || undefined,
        modalidad: v.modalidad,
        url_forms: esForms ? v.url_forms.trim() : undefined,
        id_actividad: v.id_actividad ? Number(v.id_actividad) : undefined,
        fecha_cierre: v.fecha_cierre || undefined,
        notificar: v.notificar,
        destinatarios_notificacion: v.destinatarios_notificacion,
        mensaje_notificacion: v.mensaje_notificacion || undefined,
        preguntas: esForms
          ? undefined
          : v.preguntas.map((p) => ({
              enunciado: p['enunciado'].trim(),
              tipo: p['tipo'],
              obligatoria: p['obligatoria'],
              opciones: p['tipo'] === 'OPCION_MULTIPLE' ? this.opciones(p['opciones']) : undefined,
            })),
      })
      .subscribe({
        next: (e) => {
          this.enviando.set(false);
          this.intentoFallido.set(false);
          this.preguntas.clear();
          this.form.reset();
          this.agregarPregunta();
          this.mostrarFormulario.set(false);
          this.mensajeOk.set(
            `Encuesta «${e.titulo}» publicada.${v.notificar ? ' Se emitió una notificación a los destinatarios seleccionados.' : ''} Las respuestas de Google Forms se consultan en el formulario externo.`,
          );
          this.cargar();
        },
        error: (err) => {
          this.enviando.set(false);
          this.error.set(mensajeError(err, 'No fue posible crear la encuesta.'));
        },
      });
  }

  alternarActiva(e: EncuestaFila): void {
    this.http.patch(`${API_URL}/encuestas/${e.id_encuesta}`, { activa: !e.activa }).subscribe({
      next: () => this.cargar(),
      error: (err) => this.error.set(mensajeError(err, 'No fue posible cambiar el estado de la encuesta.')),
    });
  }

  private opciones(texto: string): string[] {
    return (texto ?? '')
      .split('\n')
      .map((o) => o.trim())
      .filter(Boolean);
  }

  private cargar(): void {
    this.http.get<EncuestaFila[]>(`${API_URL}/encuestas`).subscribe({
      next: (lista) => this.encuestas.set(lista),
      error: (err) => this.error.set(mensajeError(err, 'No fue posible cargar las encuestas.')),
    });
  }
}
