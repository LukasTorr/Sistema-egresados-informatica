import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ActividadesModule } from './actividades/actividades.module';
import { AuthModule } from './auth/auth.module';
import { JwtAuthGuard } from './auth/guards/jwt-auth.guard';
import { RolesGuard } from './auth/guards/roles.guard';
import { ComunicacionesModule } from './comunicaciones/comunicaciones.module';
import { RUTA_ENTORNO, validarEntorno } from './config/entorno';
import { CorreoModule } from './correo/correo.module';
import { EgresadosModule } from './egresados/egresados.module';
import { EncuestasModule } from './encuestas/encuestas.module';
import { CarrerasModule } from './especialidades/especialidades.module';
import { OfertasModule } from './ofertas/ofertas.module';
import { PrismaModule } from './prisma/prisma.module';
import { UbicacionesModule } from './ubicaciones/ubicaciones.module';
import { UsuariosModule } from './usuarios/usuarios.module';

@Module({
  imports: [
    // Lee .env en desarrollo o .env.production con NODE_ENV=production (ver config/entorno.ts).
    ConfigModule.forRoot({ isGlobal: true, envFilePath: RUTA_ENTORNO, validate: validarEntorno }),
    PrismaModule,
    AuthModule,
    UsuariosModule,
    CarrerasModule,
    UbicacionesModule,
    EgresadosModule,
    CorreoModule,
    ComunicacionesModule,
    OfertasModule,
    ActividadesModule,
    EncuestasModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}
