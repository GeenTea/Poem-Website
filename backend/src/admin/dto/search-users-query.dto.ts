import { Min, Max, IsOptional, IsString, IsInt, MaxLength, IsArray, IsIn } from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { Role } from 'generated/prisma/client';

export class SearchUsersQueryDto {
    @IsOptional()
    @IsString()
    @MaxLength(100)
    q?: string;

    // ?roles=MODERATOR,ADMIN returns only users with those roles (Team page).
    // Query values arrive as strings, so split on commas first
    @IsOptional()
    @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.split(',') : value))
    @IsArray()
    @IsIn(Object.values(Role), { each: true })
    roles?: Role[];

    @IsOptional()
    @IsInt()
    @Type(() => Number)
    @Min(1)
    page?: number = 1;

    @IsOptional()
    @IsInt()
    @Type(() => Number)
    @Min(1)
    @Max(50)
    limit?: number =20;
}
