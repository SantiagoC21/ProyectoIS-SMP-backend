import 'reflect-metadata';
import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { crearErrorDeValidacion } from './common/validation/validation-exception.factory';

/**
 * Punto de entrada de la API REST del Sistema Académico.
 * Prefijo /api/v1 tal como lo define la matriz de trazabilidad (RF-01).
 */
async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);

  app.setGlobalPrefix('api/v1');
  app.enableCors({ origin: process.env.CORS_ORIGIN ?? 'http://localhost:8080' });

  // Validación global de entrada: elimina campos no declarados en los DTO,
  // rechaza campos extra y convierte tipos (query params -> number, etc.).
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: crearErrorDeValidacion,
    }),
  );

  // Manejo de errores centralizado: todas las respuestas de error tienen el mismo formato.
  app.useGlobalFilters(new AllExceptionsFilter());
  app.enableShutdownHooks();

  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port);
  Logger.log(`API escuchando en http://localhost:${port}/api/v1`, 'Bootstrap');
}

void bootstrap();
