import { Transform } from 'class-transformer';
import { IsIn, IsString, IsNotEmpty, MaxLength } from 'class-validator';
import { ReportType } from 'generated/prisma/client';

// На что можно пожаловаться: комментарий, стих или сам пользователь
export const REPORTABLE_TYPES = [ReportType.COMMENT, ReportType.POEM, ReportType.USER] as const;
export type ReportableType = (typeof REPORTABLE_TYPES)[number];

export class CreateReportDto {
    // Что именно: комментарий, стих или пользователь
    @IsIn(REPORTABLE_TYPES)
    type!: ReportableType;

    // id комментария, стиха или пользователя (в зависимости от type)
    @IsString()
    @IsNotEmpty()
    targetId!: string;

    @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
    @IsString()
    @IsNotEmpty()
    @MaxLength(1000)
    reason!: string;
}
