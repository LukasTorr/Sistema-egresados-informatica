import { BadRequestException, ValidationError } from '@nestjs/common';

/**
 * Traduce al español los mensajes por defecto de class-validator
 * (observación del Sprint 1: "contrasena must be longer than or equal to 6 characters").
 * Los mensajes personalizados que ya están en español se dejan tal cual.
 */
const TRADUCCIONES: Partial<Record<string, (campo: string, original: string) => string>> = {
  isNotEmpty: (c) => `${c} es obligatorio`,
  isDefined: (c) => `${c} es obligatorio`,
  isString: (c) => `${c} debe ser texto`,
  isInt: (c) => `${c} debe ser un número entero`,
  isNumber: (c) => `${c} debe ser un número`,
  isBoolean: (c) => `${c} debe ser verdadero o falso`,
  isEmail: (c) => `${c} debe ser un correo electrónico válido`,
  isUrl: (c) => `${c} debe ser un enlace válido`,
  isDateString: (c) => `${c} debe ser una fecha válida`,
  isISO8601: (c) => `${c} debe ser una fecha válida`,
  isArray: (c) => `${c} debe ser una lista`,
  isEnum: (c, o) => `${c} debe ser uno de estos valores: ${o.split(': ').pop()}`,
  isIn: (c, o) => `${c} debe ser uno de estos valores: ${o.split(': ').pop()}`,
  minLength: (c, o) => `${c} debe tener al menos ${numero(o)} caracteres`,
  maxLength: (c, o) => `${c} no puede tener más de ${numero(o)} caracteres`,
  min: (c, o) => `${c} no puede ser menor que ${numero(o)}`,
  max: (c, o) => `${c} no puede ser mayor que ${numero(o)}`,
  arrayMinSize: (c, o) => `${c} debe tener al menos ${numero(o)} elemento(s)`,
  arrayMaxSize: (c, o) => `${c} no puede tener más de ${numero(o)} elementos`,
  matches: (c) => `${c} no tiene el formato correcto`,
  whitelistValidation: (c) => `El campo ${c} no está permitido`,
  nestedValidation: (c) => `${c} tiene un formato incorrecto`,
};

function numero(texto: string): string {
  return texto.match(/-?\d+(\.\d+)?/)?.[0] ?? '';
}

function esMensajePorDefecto(propiedad: string, mensaje: string): boolean {
  return mensaje.startsWith(`${propiedad} `) || mensaje.startsWith(`property ${propiedad} `) ||
    mensaje.startsWith('nested property ') || mensaje.startsWith('each value in ');
}

function aplanar(errores: ValidationError[], prefijo = ''): string[] {
  const mensajes: string[] = [];
  for (const error of errores) {
    const campo = prefijo ? `${prefijo}.${error.property}` : error.property;
    for (const [restriccion, mensaje] of Object.entries(error.constraints ?? {})) {
      const traducir = TRADUCCIONES[restriccion];
      mensajes.push(traducir && esMensajePorDefecto(error.property, mensaje) ? traducir(campo, mensaje) : mensaje);
    }
    if (error.children?.length) mensajes.push(...aplanar(error.children, campo));
  }
  return mensajes;
}

export function fabricaErroresValidacion(errores: ValidationError[]) {
  return new BadRequestException(aplanar(errores));
}
