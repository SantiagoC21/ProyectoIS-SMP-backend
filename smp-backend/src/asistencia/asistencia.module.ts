import { Module } from '@nestjs/common';
import { AcademicoModule } from '../academico/academico.module';
import { AlertasModule } from '../alertas/alertas.module';
import { AsistenciaController } from './asistencia.controller';
import { AsistenciaService } from './asistencia.service';

@Module({
  imports: [AcademicoModule, AlertasModule],
  controllers: [AsistenciaController],
  providers: [AsistenciaService],
})
export class AsistenciaModule {}
