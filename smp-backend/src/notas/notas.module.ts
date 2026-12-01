import { Module } from '@nestjs/common';
import { AcademicoModule } from '../academico/academico.module';
import { NotasController } from './notas.controller';
import { NotasService } from './notas.service';

@Module({
  imports: [AcademicoModule],
  controllers: [NotasController],
  providers: [NotasService],
})
export class NotasModule {}
