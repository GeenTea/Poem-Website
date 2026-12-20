import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import { REPORTABLE_TYPES, type ReportableType } from './create-reports.dto';

// open = not yet resolved (resolvedAt empty), resolved = has a decision
export const REPORT_STATUSES = ['open', 'resolved'] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

/** GET /reports?status=open|resolved&type=COMMENT|POEM|USER&page=&limit= */
export class GetReportsQueryDto {
    @IsOptional()
    @IsIn(REPORT_STATUSES)
    status: ReportStatus = 'open';

    @IsOptional()
    @IsIn(REPORTABLE_TYPES)
    type?: ReportableType;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    page: number = 1;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    @Max(50)
    limit: number = 20;
}
