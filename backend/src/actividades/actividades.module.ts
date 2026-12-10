import { Module } from '@nestjs/common';
import { EncuestasModule } from '../encuestas/encuestas.module';
import { ActividadesController } from './actividades.controller';
import { ActividadesService } from './actividades.service';

@Module({
  imports: [EncuestasModule],
  controllers: [ActividadesController],
  providers: [ActividadesService],
})
export class ActividadesModule {}
