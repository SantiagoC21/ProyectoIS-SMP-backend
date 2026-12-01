import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export class ConsultarAuditoriaDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'usuarioId debe ser un entero.' })
  usuarioId?: number;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  accion?: string;

  @Type(() => Number)
  @IsInt()
  @Min(1, { message: 'pagina debe ser mayor o igual a 1.' })
  pagina: number = 1;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100, { message: 'tamanio no puede ser mayor a 100.' })
  tamanio: number = 20;
}
