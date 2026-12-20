import { Transform } from 'class-transformer';
import { IsIn, IsString, IsNotEmpty, MaxLength } from 'class-validator';
import { ReportType } from 'generated/prisma/client';

// What can be reported: a comment, a poem or a user
export const REPORTABLE_TYPES = [ReportType.COMMENT, ReportType.POEM, ReportType.USER] as const;
export type ReportableType = (typeof REPORTABLE_TYPES)[number];

export class CreateReportDto {
    // What exactly: comment, poem or user
    @IsIn(REPORTABLE_TYPES)
    type!: ReportableType;

    // id of the comment, poem or user (depending on type)
    @IsString()
    @IsNotEmpty()
    targetId!: string;

    @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
    @IsString()
    @IsNotEmpty()
    @MaxLength(1000)
    reason!: string;
}
