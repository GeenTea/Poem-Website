import {
  IsString,
  IsEmail,
  IsNotEmpty,
  MinLength,
  MaxLength,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { normalizeEmailTransform } from 'src/common/email';

export class LoginDto {
  // Required: a missing email used to cause a 500 instead of a 400
  @Transform(normalizeEmailTransform)
  @IsNotEmpty()
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsNotEmpty()
  @IsString()
  @MinLength(6)
  @MaxLength(128)
  password!: string;
}
