import { BadRequestException, ValidationError } from '@nestjs/common';

/**
 * Convierte los errores de class-validator en una respuesta 400 legible:
 * { mensaje: 'Datos de entrada inválidos', detalles: [{ campo, errores[] }] }
 */
export function crearErrorDeValidacion(errores: ValidationError[]): BadRequestException {
  const detalles = aplanar(errores);
  return new BadRequestException({ mensaje: 'Datos de entrada inválidos.', detalles });
}

function aplanar(errores: ValidationError[], prefijo = ''): { campo: string; errores: string[] }[] {
  return errores.flatMap((e) => {
    const campo = prefijo ? `${prefijo}.${e.property}` : e.property;
    const propios = e.constraints ? [{ campo, errores: Object.values(e.constraints) }] : [];
    return [...propios, ...aplanar(e.children ?? [], campo)];
  });
}
