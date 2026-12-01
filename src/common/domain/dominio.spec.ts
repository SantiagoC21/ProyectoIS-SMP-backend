import { calcularEscala, esNotaValida } from './escala';
import { esFinDeSemana, formatoPeruano, hoyEnLima, parsearFecha } from './fechas';
import { tieneConsentimientoVigente } from './consentimiento';
import { escaparCsv, generarCsv } from '../../siagie/csv.util';

describe('Escala AD/A/B/C', () => {
  it.each([
    [20, 'AD'], [18, 'AD'], [17, 'A'], [14, 'A'], [13, 'B'], [11, 'B'], [10, 'C'], [0, 'C'],
  ])('nota %i -> %s', (nota, escala) => {
    expect(calcularEscala(nota)).toBe(escala);
  });

  it('rechaza notas fuera de 0-20 o con decimales', () => {
    expect(esNotaValida(21)).toBe(false);
    expect(esNotaValida(-1)).toBe(false);
    expect(esNotaValida(15.5)).toBe(false);
    expect(() => calcularEscala(25)).toThrow(RangeError);
  });
});

describe('Fechas', () => {
  it('valida formato y existencia', () => {
    expect(parsearFecha('2026-11-20')?.toISOString()).toBe('2026-11-20T00:00:00.000Z');
    expect(parsearFecha('2026-02-30')).toBeNull();
    expect(parsearFecha('20/11/2026')).toBeNull();
  });

  it('detecta fin de semana y formatea en estilo peruano', () => {
    expect(esFinDeSemana(parsearFecha('2026-11-21')!)).toBe(true); // sábado
    expect(esFinDeSemana(parsearFecha('2026-11-20')!)).toBe(false); // viernes
    expect(formatoPeruano(parsearFecha('2026-11-05')!)).toBe('05/11/2026');
  });

  it('usa la hora de Lima para "hoy"', () => {
    // 02:00 UTC del 21 = 21:00 del 20 en Lima
    expect(hoyEnLima(new Date('2026-11-21T02:00:00Z'))).toBe('2026-11-20');
  });
});

describe('Consentimiento Ley 29733', () => {
  const f = (s: string) => new Date(s);
  it('vale el último consentimiento', () => {
    expect(tieneConsentimientoVigente([])).toBe(false);
    expect(tieneConsentimientoVigente([{ aceptado: true, fecha: f('2026-03-01'), revocadoEn: null }])).toBe(true);
    expect(
      tieneConsentimientoVigente([
        { aceptado: true, fecha: f('2026-03-01'), revocadoEn: null },
        { aceptado: false, fecha: f('2026-06-01'), revocadoEn: null },
      ]),
    ).toBe(false);
    expect(tieneConsentimientoVigente([{ aceptado: true, fecha: f('2026-03-01'), revocadoEn: f('2026-04-01') }])).toBe(false);
  });
});

describe('CSV SIAGIE', () => {
  it('escapa separadores y evita inyección de fórmulas', () => {
    expect(escaparCsv('Pérez; Juan')).toBe('"Pérez; Juan"');
    expect(escaparCsv('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(escaparCsv(15)).toBe('15');
  });

  it('genera encabezado y filas con BOM', () => {
    const csv = generarCsv([{ clave: 'a', titulo: 'A' }, { clave: 'b', titulo: 'B' }], [{ a: 'x', b: 1 }]);
    expect(csv).toBe('﻿A;B\r\nx;1\r\n');
  });
});
