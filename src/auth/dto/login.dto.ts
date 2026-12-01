import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, Matches, MaxLength } from 'class-validator';

export class LoginDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsString({ message: 'El usuario es obligatorio.' })
  @IsNotEmpty({ message: 'El usuario es obligatorio.' })
  @MaxLength(50)
  @Matches(/^[a-z0-9._-]+$/, { message: 'El usuario solo admite letras, números, punto, guion y guion bajo.' })
  username: string;

  @IsString({ message: 'La contraseña es obligatoria.' })
  @IsNotEmpty({ message: 'La contraseña es obligatoria.' })
  @MaxLength(72) // límite de bcrypt
  password: string;
}
