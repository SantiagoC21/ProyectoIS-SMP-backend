import { Type } from 'class-transformer';
import { IsInt, Min } from 'class-validator';

/** Aula + bimestre a exportar. Se usa como query (GET) y como body (POST). */
export class SeleccionSiagieDto {
  @Type(() => Number)
  @IsInt({ message: 'aulaId debe ser un entero.' })
  @Min(1)
  aulaId: number;

  @Type(() => Number)
  @IsInt({ message: 'periodoId debe ser un entero.' })
  @Min(1)
  periodoId: number;
}
