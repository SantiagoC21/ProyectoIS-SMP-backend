import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { CanalAlerta, EstadoAsistencia } from '@prisma/client';

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const MSG_FECHA = 'fecha debe tener el formato YYYY-MM-DD.';

/** GET /asistencia?aulaId=1&fecha=2026-11-20 */
export class ConsultarAsistenciaDto {
  @Type(() => Number)
  @IsInt({ message: 'aulaId debe ser un entero.' })
  @Min(1)
  aulaId: number;

  @Matches(FECHA, { message: MSG_FECHA })
  fecha: string;
}

/** PUT /asistencia — registra o corrige la asistencia de un alumno en un día. */
export class RegistrarAsistenciaDto {
  @IsInt({ message: 'aulaId debe ser un entero.' })
  @Min(1)
  aulaId: number;

  @IsInt({ message: 'alumnoId debe ser un entero.' })
  @Min(1)
  alumnoId: number;

  @Matches(FECHA, { message: MSG_FECHA })
  fecha: string;

  @IsEnum(EstadoAsistencia, { message: 'estado debe ser P, T, F o J.' })
  estado: EstadoAsistencia;

  /** Canal de la alerta si el estado es F (por defecto WhatsApp). */
  @IsOptional()
  @IsEnum(CanalAlerta, { message: 'canal debe ser WHATSAPP, SMS o CORREO.' })
  canal?: CanalAlerta;

  /** Obligatorio cuando el estado es J (falta justificada) — RF-04. */
  @ValidateIf((o: RegistrarAsistenciaDto) => o.estado === EstadoAsistencia.J || o.motivoJustificacion !== undefined)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'motivoJustificacion es obligatorio para una falta justificada.' })
  @IsNotEmpty({ message: 'motivoJustificacion es obligatorio para una falta justificada.' })
  @MaxLength(300, { message: 'motivoJustificacion admite como máximo 300 caracteres.' })
  motivoJustificacion?: string;
}

/** POST /asistencia/todos-presentes */
export class TodosPresentesDto {
  @IsInt({ message: 'aulaId debe ser un entero.' })
  @Min(1)
  aulaId: number;

  @Matches(FECHA, { message: MSG_FECHA })
  fecha: string;

  /** false (defecto): solo completa a quienes no tienen registro. true: pisa T/F/J existentes. */
  @IsOptional()
  @IsBoolean({ message: 'sobrescribir debe ser true o false.' })
  sobrescribir?: boolean;
}
