import { Min, Max, IsOptional, IsString, IsInt, MaxLength, IsArray, IsIn } from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { Role } from 'generated/prisma/client';

export class SearchUsersQueryDto {
    @IsOptional()
    @IsString()
    @MaxLength(100)
    q?: string;

    // ?roles=MODERATOR,ADMIN — только пользователи с этими ролями (страница Team).
    // В query всё приходит строкой, поэтому сначала режем её по запятой в массив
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
