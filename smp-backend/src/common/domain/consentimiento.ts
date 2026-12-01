/** Campos mínimos de un consentimiento para evaluarlo. */
export interface ConsentimientoLike {
  aceptado: boolean;
  fecha: Date;
  revocadoEn: Date | null;
}

/**
 * Ley N° 29733: solo se notifica al apoderado si su ÚLTIMO consentimiento
 * fue aceptado y no ha sido revocado.
 */
export function tieneConsentimientoVigente(consentimientos: ConsentimientoLike[]): boolean {
  if (!consentimientos.length) return false;
  const ultimo = [...consentimientos].sort((a, b) => b.fecha.getTime() - a.fecha.getTime())[0];
  return ultimo.aceptado && ultimo.revocadoEn === null;
}
