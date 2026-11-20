import { SetMetadata } from '@nestjs/common';
import { RolCuenta } from '@prisma/client';

export const ROLES_KEY = 'roles';

/** Restringe el endpoint a los roles indicados (lo aplica RolesGuard). */
export const Roles = (...roles: RolCuenta[]) => SetMetadata(ROLES_KEY, roles);

/** Personal que gestiona el sistema: Jefatura de Carrera (ADMINISTRADOR) y Secretaría (FUNCIONARIO). */
export const ROLES_GESTION: RolCuenta[] = [RolCuenta.ADMINISTRADOR, RolCuenta.FUNCIONARIO];

/** Atajo para los endpoints de gestión que comparten Jefatura y Secretaría. */
export const SoloPersonal = () => Roles(...ROLES_GESTION);
