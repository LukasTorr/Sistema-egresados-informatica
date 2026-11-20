import { randomInt } from 'crypto';

// Sin caracteres que se confunden al leerlos en un correo (0/O, 1/l/I).
const MAYUSCULAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const MINUSCULAS = 'abcdefghijkmnpqrstuvwxyz';
const DIGITOS = '23456789';
const TODOS = MAYUSCULAS + MINUSCULAS + DIGITOS;

const elegir = (conjunto: string) => conjunto[randomInt(conjunto.length)];

/** Contraseña aleatoria de 10 caracteres con al menos una mayúscula, una minúscula y un dígito. */
export function generarContrasenaTemporal(largo = 10): string {
  const caracteres = [elegir(MAYUSCULAS), elegir(MINUSCULAS), elegir(DIGITOS)];
  while (caracteres.length < largo) caracteres.push(elegir(TODOS));
  for (let i = caracteres.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [caracteres[i], caracteres[j]] = [caracteres[j], caracteres[i]];
  }
  return caracteres.join('');
}
