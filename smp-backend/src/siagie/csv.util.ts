/**
 * Genera CSV compatible con Excel en español:
 * - separador ";" (Excel en configuración regional de Perú usa coma decimal),
 * - BOM UTF-8 para que se vean bien las tildes,
 * - comillas en los valores que contienen separador, comillas o saltos de línea.
 */
export const SEPARADOR = ';';
const BOM = '﻿';

export function escaparCsv(valor: string | number): string {
  const texto = String(valor);
  // Evita inyección de fórmulas al abrir el CSV en Excel (=, +, -, @ al inicio).
  const seguro = /^[=+\-@]/.test(texto) ? `'${texto}` : texto;
  return /[";\n\r]/.test(seguro) ? `"${seguro.replace(/"/g, '""')}"` : seguro;
}

export function generarCsv<T extends Record<string, string | number>>(
  columnas: { clave: keyof T; titulo: string }[],
  filas: T[],
): string {
  const encabezado = columnas.map((c) => escaparCsv(c.titulo)).join(SEPARADOR);
  const cuerpo = filas.map((f) => columnas.map((c) => escaparCsv(f[c.clave])).join(SEPARADOR));
  return BOM + [encabezado, ...cuerpo].join('\r\n') + '\r\n';
}
