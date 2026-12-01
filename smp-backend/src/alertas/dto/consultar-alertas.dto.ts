import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, Min } from 'class-validator';
import { CanalAlerta, EstadoAlerta } from '@prisma/client';

export class ConsultarAlertasDto {
  @IsOptional()
  @IsEnum(EstadoAlerta, { message: 'estado debe ser PENDIENTE, ENVIADA, FALLIDA o ANULADA.' })
  estado?: EstadoAlerta;

  @IsOptional()
  @IsEnum(CanalAlerta, { message: 'canal debe ser WHATSAPP, SMS o CORREO.' })
  canal?: CanalAlerta;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  aulaId?: number;
}
