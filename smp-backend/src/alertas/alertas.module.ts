import { Module } from '@nestjs/common';
import { AlertasController } from './alertas.controller';
import { AlertasService } from './alertas.service';
import { NOTIFICADOR, NotificadorSimulado } from './notificador.service';

@Module({
  controllers: [AlertasController],
  providers: [AlertasService, { provide: NOTIFICADOR, useClass: NotificadorSimulado }],
  exports: [AlertasService],
})
export class AlertasModule {}
