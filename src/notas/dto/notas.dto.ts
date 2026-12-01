import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
import { NOTA_MAXIMA, NOTA_MINIMA } from '../../common/domain/escala';

/** GET /notas?aulaId=1&periodoId=1&cursoId=2 */
export class ConsultarNotasDto {
  @Type(() => Number)
  @IsInt({ message: 'aulaId debe ser un entero.' })
  @Min(1)
  aulaId: number;

  @Type(() => Number)
  @IsInt({ message: 'periodoId debe ser un entero.' })
  @Min(1)
  periodoId: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'cursoId debe ser un entero.' })
  @Min(1)
  cursoId?: number;
}

/** PUT /notas — registra o corrige una nota vigesimal. */
export class RegistrarNotaDto {
  @IsInt({ message: 'matriculaId debe ser un entero.' })
  @Min(1)
  matriculaId: number;

  @IsInt({ message: 'cursoId debe ser un entero.' })
  @Min(1)
  cursoId: number;

  @IsInt({ message: 'periodoId debe ser un entero.' })
  @Min(1)
  periodoId: number;

  @IsInt({ message: 'La nota debe ser un número entero.' })
  @Min(NOTA_MINIMA, { message: `La nota mínima es ${NOTA_MINIMA}.` })
  @Max(NOTA_MAXIMA, { message: `La nota máxima es ${NOTA_MAXIMA}.` })
  valor: number;
}
