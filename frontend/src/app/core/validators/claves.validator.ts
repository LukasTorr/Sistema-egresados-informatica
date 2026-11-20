import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

/**
 * Validador de grupo: la confirmación debe ser igual a la contraseña.
 * Solo marca el error cuando ambos campos tienen valor.
 */
export function clavesCoinciden(
  campo = 'nueva',
  confirmacion = 'confirmacion',
  error = 'noCoinciden',
): ValidatorFn {
  return (group: AbstractControl): ValidationErrors | null => {
    const clave = group.get(campo)?.value;
    const repetida = group.get(confirmacion)?.value;
    return clave && repetida && clave !== repetida ? { [error]: true } : null;
  };
}
