import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import {
  USERNAME_PATTERN,
  USERNAME_RULE_MESSAGE,
  normalizeUsername,
} from 'src/common/username';
import { normalizeEmailTransform } from 'src/common/email';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

// Password change: current password first, then the new one (same rules as registration)
export class ChangePasswordDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  currentPassword!: string;

  @IsString()
  @MinLength(6)
  @MaxLength(128)
  newPassword!: string;
}

export class ChangeUsernameDto {
  @Transform(normalizeUsername)
  @IsString()
  @Matches(USERNAME_PATTERN, { message: USERNAME_RULE_MESSAGE })
  username!: string;
}

// Email change step 2: the code from the email
export class VerifyEmailCodeDto {
  @Transform(trim)
  @Matches(/^\d{6}$/, { message: 'Code must be 6 digits' })
  code!: string;
}

// Step 3: new email plus the token received for the correct code
export class ChangeEmailDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  emailToken!: string;

  @Transform(normalizeEmailTransform) // trimmed and lowercase
  @IsEmail()
  @MaxLength(254)
  newEmail!: string;
}

// Account deletion: confirmed with the password
export class DeleteAccountDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  password!: string;
}
