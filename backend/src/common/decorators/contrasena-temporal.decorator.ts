import { SetMetadata } from '@nestjs/common';

export const PERMITE_CONTRASENA_TEMPORAL = 'permiteContrasenaTemporal';

/**
 * Rutas que se pueden usar mientras la cuenta tiene una contraseña temporal
 * (ver su perfil y cambiar la contraseña). Todas las demás responden 403 hasta que la cambie.
 */
export const PermiteContrasenaTemporal = () => SetMetadata(PERMITE_CONTRASENA_TEMPORAL, true);
