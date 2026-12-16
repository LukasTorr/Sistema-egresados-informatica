import { Module } from '@nestjs/common';
import { ComunicacionesModule } from '../comunicaciones/comunicaciones.module';
import { EncuestasController } from './encuestas.controller';
import { EncuestasService } from './encuestas.service';

@Module({
  imports: [ComunicacionesModule],
  controllers: [EncuestasController],
  providers: [EncuestasService],
  exports: [EncuestasService],
})
export class EncuestasModule {}
