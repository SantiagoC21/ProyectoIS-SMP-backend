/**
 * Utilidades de fecha para columnas DATE de PostgreSQL.
 * Las fechas se manejan como 'YYYY-MM-DD' y se guardan a medianoche UTC
 * para que no cambien de día por la zona horaria (Perú = UTC-5).
 */

const FORMATO_ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Convierte 'YYYY-MM-DD' a Date (00:00 UTC). Devuelve null si la fecha no existe (ej. 2026-02-30). */
export function parsearFecha(texto: string): Date | null {
  if (!FORMATO_ISO.test(texto)) return null;
  const fecha = new Date(`${texto}T00:00:00.000Z`);
  return Number.isNaN(fecha.getTime()) || aTexto(fecha) !== texto ? null : fecha;
}

/** Date -> 'YYYY-MM-DD'. */
export function aTexto(fecha: Date): string {
  return fecha.toISOString().slice(0, 10);
}

/** Fecha de hoy en Lima como 'YYYY-MM-DD'. */
export function hoyEnLima(ahora: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(ahora);
}

/** Sábado o domingo (no hay clases). */
export function esFinDeSemana(fecha: Date): boolean {
  const dia = fecha.getUTCDay();
  return dia === 0 || dia === 6;
}

/** Fecha en formato peruano, ej. 05/11/2026. */
export function formatoPeruano(fecha: Date): string {
  const [anio, mes, dia] = aTexto(fecha).split('-');
  return `${dia}/${mes}/${anio}`;
}
