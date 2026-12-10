import { Module } from '@nestjs/common';
import { ComunicacionesModule } from '../comunicaciones/comunicaciones.module';
import { OfertasController } from './ofertas.controller';
import { OfertasService } from './ofertas.service';

@Module({
  imports: [ComunicacionesModule],
  controllers: [OfertasController],
  providers: [OfertasService],
})
export class OfertasModule {}
