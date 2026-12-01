import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { Request, Response } from 'express';
import { traducirErrorBd } from './errores-bd';

/** Formato único de error que recibe el frontend. */
export interface RespuestaError {
  statusCode: number;
  error: string;
  mensaje: string;
  detalles?: unknown;
  ruta: string;
  timestamp: string;
}

/**
 * Filtro global de excepciones.
 * - HttpException (400, 401, 403, 404, 409, 422...) se devuelve tal cual.
 * - Errores conocidos de Prisma se traducen a códigos HTTP comprensibles.
 * - Errores de restricciones y triggers de PostgreSQL se devuelven con su mensaje (409/422/403).
 * - Cualquier otro error se registra en el log y se responde 500 sin exponer detalles internos.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<Request>();
    const res = ctx.getResponse<Response>();

    const { statusCode, mensaje, detalles } = this.resolver(exception);

    if (statusCode >= 500) {
      this.logger.error(
        `${req.method} ${req.url} -> ${statusCode}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    const cuerpo: RespuestaError = {
      statusCode,
      error: HttpStatus[statusCode] ?? 'ERROR',
      mensaje,
      ...(detalles !== undefined && { detalles }),
      ruta: req.url,
      timestamp: new Date().toISOString(),
    };
    res.status(statusCode).json(cuerpo);
  }

  private resolver(exception: unknown): { statusCode: number; mensaje: string; detalles?: unknown } {
    if (exception instanceof HttpException) {
      const respuesta = exception.getResponse();
      if (typeof respuesta === 'string') {
        return { statusCode: exception.getStatus(), mensaje: respuesta };
      }
      const r = respuesta as { message?: string | string[]; mensaje?: string; detalles?: unknown };
      const mensaje = r.mensaje ?? (Array.isArray(r.message) ? r.message.join('; ') : r.message) ?? exception.message;
      return { statusCode: exception.getStatus(), mensaje, detalles: r.detalles };
    }

    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      switch (exception.code) {
        case 'P2002': // violación de restricción única
          return {
            statusCode: HttpStatus.CONFLICT,
            mensaje: 'El registro ya existe (dato duplicado).',
            detalles: { campos: exception.meta?.target },
          };
        case 'P2003': // violación de llave foránea
          return { statusCode: HttpStatus.CONFLICT, mensaje: 'El registro está relacionado con otros datos.' };
        case 'P2025': // registro no encontrado
          return { statusCode: HttpStatus.NOT_FOUND, mensaje: 'El registro solicitado no existe.' };
        default:
          // Otros códigos (P2004, P2010...) pueden traer el error original de PostgreSQL
          return traducirErrorBd(exception.message) ?? {
            statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
            mensaje: 'Error de base de datos.',
          };
      }
    }

    // Errores lanzados por los triggers y CHECK de la base (ej. "El bimestre está cerrado").
    // Prisma no los reconoce y llegan como "UnknownRequestError": se traducen a 409/422/403.
    if (exception instanceof Prisma.PrismaClientUnknownRequestError) {
      const traducido = traducirErrorBd(exception.message);
      if (traducido) return traducido;
    }

    if (exception instanceof Prisma.PrismaClientValidationError) {
      return { statusCode: HttpStatus.BAD_REQUEST, mensaje: 'Datos inválidos para la operación.' };
    }

    return { statusCode: HttpStatus.INTERNAL_SERVER_ERROR, mensaje: 'Error interno del servidor.' };
  }
}
