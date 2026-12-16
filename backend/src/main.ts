import { INestApplication, Logger, ValidationPipe } from '@nestjs/common';
import { HttpAdapterHost, NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { ARCHIVO_ENTORNO, ES_PRODUCCION } from './config/entorno';
import { PrismaExcepcionFilter } from './common/filtros/prisma-excepcion.filter';
import { fabricaErroresValidacion } from './common/validacion';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.setGlobalPrefix('api');
  // CORS_ORIGEN permite restringir el acceso al dominio del frontend en producción
  // (separados por coma). Sin definir, se acepta cualquier origen, como en desarrollo.
  const origenes = process.env.CORS_ORIGEN?.split(',').map((o) => o.trim()).filter(Boolean);
  app.enableCors(origenes?.length ? { origin: origenes } : undefined);
  app.enableShutdownHooks();
  app.useGlobalFilters(new PrismaExcepcionFilter(app.get(HttpAdapterHost).httpAdapter));
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: fabricaErroresValidacion,
    }),
  );

  // Swagger: activo en desarrollo; en producción solo si SWAGGER_HABILITADO=true.
  const swaggerHabilitado = (process.env.SWAGGER_HABILITADO ?? (ES_PRODUCCION ? 'false' : 'true')).trim() === 'true';
  if (swaggerHabilitado) configurarSwagger(app);

  const port = process.env.PORT ?? 3000;
  await app.listen(port);
  const logger = new Logger('Bootstrap');
  logger.log(`Entorno: ${ES_PRODUCCION ? 'producción' : 'desarrollo'} (variables de ${ARCHIVO_ENTORNO})`);
  logger.log(`API escuchando en http://localhost:${port}/api`);
  if (swaggerHabilitado) logger.log(`Swagger disponible en http://localhost:${port}/docs`);
}

function configurarSwagger(app: INestApplication) {
  const config = new DocumentBuilder()
    .setTitle('Sistema de Seguimiento de Egresados ICCI')
    .setDescription(
      'Inicio de sesión por rol (HU-13), registro (HU-01), consulta y actualización (HU-02), ' +
        'carga masiva (HU-03), comunicaciones (HU-04), ofertas laborales (HU-05, HU-06), actividades con cupo ' +
        '(HU-07), asistencia automática con código (HU-08), encuestas a los asistentes (HU-09) e informes de ' +
        'cierre (HU-10).\n\n' +
        'Para probar los endpoints protegidos: usa POST /api/auth/login, copia el ' +
        '`access_token` y pégalo en el botón **Authorize**.',
    )
    .setVersion('0.1.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('docs', app, document, {
    swaggerOptions: { persistAuthorization: true },
  });
}
void bootstrap();
