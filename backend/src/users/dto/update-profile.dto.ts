import { Transform } from 'class-transformer';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/**
 * What a user can change in their profile via PATCH /users/me.
 * username, email and password are intentionally absent: extra fields
 * are rejected with 400 by ValidationPipe (forbidNonWhitelisted).
 */
export class UpdateProfileDto {
    @IsOptional()
    @Transform(trim)
    @IsString()
    @MinLength(1)
    @MaxLength(40)
    displayName?: string;

    // Empty string means "clear bio" (becomes null in the DB)
    @IsOptional()
    @Transform(trim)
    @IsString()
    @MaxLength(300)
    bio?: string;
}
