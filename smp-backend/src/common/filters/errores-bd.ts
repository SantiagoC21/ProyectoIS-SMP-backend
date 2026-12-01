import { HttpStatus } from '@nestjs/common';

/**
 * Traduce los errores que lanza PostgreSQL (restricciones y triggers del script
 * smp_academico.sql) a una respuesta HTTP comprensible.
 *
 * Prisma no reconoce los errores de los triggers: los entrega como
 * PrismaClientUnknownRequestError con un texto del tipo
 *   PostgresError { code: "23514", message: "El bimestre está cerrado: ...", ... }
 * Aquí se extraen el código SQLSTATE y el mensaje.
 */
export interface ErrorBdTraducido {
  statusCode: number;
  mensaje: string;
}

/** Códigos SQLSTATE de PostgreSQL que usa la base del colegio. */
const SQLSTATE = {
  CHECK: '23514', // check_violation (CHECK y triggers de reglas)
  UNICO: '23505', // unique_violation
  LLAVE_FORANEA: '23503', // foreign_key_violation
  EXCLUSION: '23P01', // exclusion_violation (bimestres cruzados)
  SIN_PRIVILEGIO: '42501', // insufficient_privilege (bitácora inmutable)
} as const;

/** Extrae { code, message } del texto del error de Prisma. Devuelve null si no es un error de PostgreSQL. */
export function extraerErrorPostgres(texto: string): { code: string; message: string } | null {
  const code = /code:\s*"([0-9A-Z]{5})"/.exec(texto)?.[1];
  if (!code) return null;
  const message = /message:\s*"((?:[^"\\]|\\.)*)"/.exec(texto)?.[1] ?? '';
  return { code, message: message.replace(/\\"/g, '"') };
}

/**
 * Los mensajes de nuestros triggers están en español y se pueden mostrar al usuario.
 * Los mensajes internos de PostgreSQL ("new row for relation ... violates ...") no.
 */
function esMensajeTecnico(mensaje: string): boolean {
  return /^(new row|duplicate key|insert or update|update or delete|conflicting key)/i.test(mensaje);
}

export function traducirErrorBd(texto: string): ErrorBdTraducido | null {
  const error = extraerErrorPostgres(texto);
  if (!error) return null;
  const propio = error.message && !esMensajeTecnico(error.message) ? error.message : null;

  switch (error.code) {
    case SQLSTATE.CHECK:
      return {
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        mensaje: propio ?? 'Los datos no cumplen las reglas del sistema.',
      };
    case SQLSTATE.UNICO:
      return { statusCode: HttpStatus.CONFLICT, mensaje: propio ?? 'El registro ya existe (dato duplicado).' };
    case SQLSTATE.EXCLUSION:
      return { statusCode: HttpStatus.CONFLICT, mensaje: propio ?? 'Las fechas se cruzan con otro registro.' };
    case SQLSTATE.LLAVE_FORANEA:
      return { statusCode: HttpStatus.CONFLICT, mensaje: 'El registro está relacionado con otros datos.' };
    case SQLSTATE.SIN_PRIVILEGIO:
      return { statusCode: HttpStatus.FORBIDDEN, mensaje: propio ?? 'Operación no permitida.' };
    default:
      return null;
  }
}
