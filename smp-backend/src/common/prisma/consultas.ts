/**
 * Fragmentos de consulta Prisma reutilizados por varios módulos.
 * Antes cada servicio repetía el mismo "include" anidado de apoderados y consentimientos.
 */
import { Prisma, TipoConsentimiento } from '@prisma/client';

/**
 * Solo los consentimientos de tipo NOTIFICACIONES deciden si se puede avisar al apoderado
 * (Ley N° 29733). Los de BIOMETRIA o DATOS_PERSONALES no cuentan para las alertas.
 */
export const CONSENTIMIENTOS_DE_NOTIFICACION = {
  where: { tipo: TipoConsentimiento.NOTIFICACIONES },
} satisfies Prisma.ConsentimientoFindManyArgs;

/** Apoderado con sus consentimientos de notificación. */
export const APODERADO_CON_CONSENTIMIENTO = {
  consentimientos: CONSENTIMIENTOS_DE_NOTIFICACION,
} satisfies Prisma.ApoderadoInclude;

/** Alumno con todos sus apoderados y el consentimiento de cada uno. */
export const ALUMNO_CON_APODERADOS = {
  apoderados: { include: { apoderado: { include: APODERADO_CON_CONSENTIMIENTO } } },
} satisfies Prisma.AlumnoInclude;
