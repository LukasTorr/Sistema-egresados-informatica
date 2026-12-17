import { PrismaClient, RolCuenta, CargoFuncionario, RolFuncionario } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { cargarEntorno, ES_PRODUCCION } from '../src/config/entorno';

cargarEntorno();
const prisma = new PrismaClient();

const CARRERAS = [
  'Ingeniería Civil en Computación e Informática',
  'Ingeniería en Ciencia de Datos',
];

async function main() {
  const correo = (process.env.ADMIN_CORREO ?? 'admin@icci.cl').toLowerCase();
  const contrasena = process.env.ADMIN_CONTRASENA ?? 'Admin1234';
  if (ES_PRODUCCION && (contrasena === 'Admin1234' || contrasena.includes('CAMBIAR') || contrasena.length < 12)) {
    throw new Error('En producción define ADMIN_CONTRASENA (12 caracteres o más, distinta de la de ejemplo)');
  }

  for (const nombre of CARRERAS) {
    await prisma.carrera.upsert({ where: { nombre }, update: {}, create: { nombre } });
  }

  await prisma.cuenta.upsert({
    where: { correo },
    update: {},
    create: {
      correo,
      contrasena_hash: await bcrypt.hash(contrasena, 10),
      rol: RolCuenta.ADMINISTRADOR,
      fecha_verificacion: new Date(),
      funcionario: {
        create: {
          nombres: 'Administrador',
          apellido_paterno: 'Sistema',
          cargo: CargoFuncionario.OTRO, // se muestra como "Administrador"; el jefe de carrera se crea desde la plataforma
          rol_funcionario: RolFuncionario.ADMINISTRADOR,
        },
      },
    },
  });

  // En producción no se muestra la contraseña en la consola (quedaría en los logs del servidor).
  console.log(`Seed listo. Admin: ${correo}${ES_PRODUCCION ? '' : ` / ${contrasena}`}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
