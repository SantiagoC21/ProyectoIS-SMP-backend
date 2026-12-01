import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { PrismaModule } from './prisma/prisma.module';
import { AuditoriaModule } from './auditoria/auditoria.module';
import { AuthModule } from './auth/auth.module';
import { AcademicoModule } from './academico/academico.module';
import { AsistenciaModule } from './asistencia/asistencia.module';
import { AlertasModule } from './alertas/alertas.module';
import { NotasModule } from './notas/notas.module';
import { SiagieModule } from './siagie/siagie.module';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RolesGuard } from './common/guards/roles.guard';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    AuditoriaModule,
    AuthModule,
    AcademicoModule,
    AsistenciaModule,
    AlertasModule,
    NotasModule,
    SiagieModule,
  ],
  providers: [
    // Todas las rutas exigen JWT salvo las marcadas con @Public().
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    // Luego se verifica el rol declarado con @Roles(...).
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}
