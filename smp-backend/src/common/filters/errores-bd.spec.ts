import { extraerErrorPostgres, traducirErrorBd } from './errores-bd';

/** Texto real con el formato que entrega Prisma cuando un trigger de PostgreSQL rechaza la operación. */
const errorPrisma = (code: string, message: string) =>
  `Invalid \`prisma.nota.update()\` invocation:\n\nError occurred during query execution:\n` +
  `ConnectorError(ConnectorError { user_facing_error: None, kind: QueryError(PostgresError { code: "${code}", ` +
  `message: "${message}", severity: "ERROR", detail: None, column: None, hint: None }), transient: false })`;

describe('Traducción de errores de PostgreSQL', () => {
  it('extrae el código SQLSTATE y el mensaje', () => {
    expect(extraerErrorPostgres(errorPrisma('23514', 'El bimestre está cerrado'))).toEqual({
      code: '23514',
      message: 'El bimestre está cerrado',
    });
    expect(extraerErrorPostgres('Error cualquiera sin código')).toBeNull();
  });

  it('trigger de bimestre cerrado -> 422 con el mensaje del trigger (antes era 500)', () => {
    expect(traducirErrorBd(errorPrisma('23514', 'El bimestre está cerrado: no se pueden modificar sus notas'))).toEqual({
      statusCode: 422,
      mensaje: 'El bimestre está cerrado: no se pueden modificar sus notas',
    });
  });

  it('CHECK con mensaje técnico -> 422 con mensaje genérico en español', () => {
    const r = traducirErrorBd(errorPrisma('23514', 'new row for relation \\"nota\\" violates check constraint \\"nota_valor_check\\"'));
    expect(r).toEqual({ statusCode: 422, mensaje: 'Los datos no cumplen las reglas del sistema.' });
  });

  it('duplicado, bimestres cruzados y bitácora inmutable', () => {
    expect(traducirErrorBd(errorPrisma('23505', 'duplicate key value violates unique constraint'))?.statusCode).toBe(409);
    expect(traducirErrorBd(errorPrisma('23P01', 'conflicting key value violates exclusion constraint'))).toEqual({
      statusCode: 409,
      mensaje: 'Las fechas se cruzan con otro registro.',
    });
    expect(traducirErrorBd(errorPrisma('42501', 'La bitácora de auditoría es de solo inserción'))).toEqual({
      statusCode: 403,
      mensaje: 'La bitácora de auditoría es de solo inserción',
    });
  });

  it('código desconocido -> null (el filtro responde 500 sin exponer detalles)', () => {
    expect(traducirErrorBd(errorPrisma('XX000', 'internal error'))).toBeNull();
  });
});
