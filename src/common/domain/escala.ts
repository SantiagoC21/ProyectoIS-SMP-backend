/** Escala literal usada en el frontend: AD 18-20, A 14-17, B 11-13, C 0-10. */
export type Escala = 'AD' | 'A' | 'B' | 'C';

export const NOTA_MINIMA = 0;
export const NOTA_MAXIMA = 20;

/** Nota vigesimal válida: entero entre 0 y 20. */
export function esNotaValida(valor: number): boolean {
  return Number.isInteger(valor) && valor >= NOTA_MINIMA && valor <= NOTA_MAXIMA;
}

/** Convierte la nota vigesimal (0-20) a la escala AD/A/B/C. */
export function calcularEscala(valor: number): Escala {
  if (!esNotaValida(valor)) {
    throw new RangeError(`Nota fuera de rango: ${valor}`);
  }
  if (valor >= 18) return 'AD';
  if (valor >= 14) return 'A';
  if (valor >= 11) return 'B';
  return 'C';
}
