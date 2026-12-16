import { Module } from '@nestjs/common';
import { ComunicacionesModule } from '../comunicaciones/comunicaciones.module';
import { EncuestasModule } from '../encuestas/encuestas.module';
import { ActividadesController } from './actividades.controller';
import { ActividadesService } from './actividades.service';

@Module({
  imports: [ComunicacionesModule, EncuestasModule],
  controllers: [ActividadesController],
  providers: [ActividadesService],
})
export class ActividadesModule {}
