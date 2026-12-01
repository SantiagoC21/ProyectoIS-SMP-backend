import { Module } from '@nestjs/common';
import { AcademicoModule } from '../academico/academico.module';
import { SiagieController } from './siagie.controller';
import { SiagieService } from './siagie.service';

@Module({
  imports: [AcademicoModule],
  controllers: [SiagieController],
  providers: [SiagieService],
})
export class SiagieModule {}
