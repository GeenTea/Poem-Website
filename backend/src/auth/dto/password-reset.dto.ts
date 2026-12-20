import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { normalizeEmailTransform } from 'src/common/email';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

// Step 1: which email to send the code to
export class ForgotPasswordDto {
  @Transform(normalizeEmailTransform)
  @IsEmail()
  @MaxLength(254)
  email!: string;
}

// Step 2: verify the code from the email
export class VerifyResetCodeDto {
  @Transform(normalizeEmailTransform)
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @Transform(trim)
  @Matches(/^\d{6}$/, { message: 'Code must be 6 digits' })
  code!: string;
}

// Step 3: new password (same rules as registration)
export class ResetPasswordDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  resetToken!: string;

  @IsString()
  @MinLength(6)
  @MaxLength(128)
  password!: string;
}
