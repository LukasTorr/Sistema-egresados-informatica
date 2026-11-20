import { Transform } from 'class-transformer';
import { normalizarRut } from '../validators/rut.validator';

/**
 * Transformaciones de entrada compartidas por los DTO.
 * Se aplican antes de validar, así cada regla recibe el valor ya limpio.
 */

const esTexto = (valor: unknown): valor is string => typeof valor === 'string';

/** Quita los espacios al inicio y al final. */
export const Recortar = () => Transform(({ value }) => (esTexto(value) ? value.trim() : value));

/** Recorta y pasa a minúsculas (correos y usuarios de inicio de sesión). */
export const Minusculas = (opciones: { vacioComoAusente?: boolean } = {}) =>
  Transform(({ value }) => {
    if (!esTexto(value)) return value;
    const limpio = value.trim().toLowerCase();
    return opciones.vacioComoAusente && !limpio ? undefined : limpio;
  });

/** Recorta y pasa a mayúsculas (códigos). */
export const Mayusculas = () => Transform(({ value }) => (esTexto(value) ? value.trim().toUpperCase() : value));

/** Deja el RUT en formato 12345678-9. */
export const RutNormalizado = () => Transform(({ value }) => (esTexto(value) ? normalizarRut(value) : value));

/**
 * Trata como "no enviado" un campo opcional que llega vacío desde un formulario
 * ('' o null y, si se pide, 0), para que @IsOptional lo omita.
 */
export const VacioComoAusente = (opciones: { ceroComoVacio?: boolean } = {}) =>
  Transform(({ value }) => {
    if (value === '' || value === null || (opciones.ceroComoVacio && value === 0)) return undefined;
    return esTexto(value) ? value.trim() : value;
  });
