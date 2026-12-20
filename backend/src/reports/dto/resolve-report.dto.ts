import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

// How to close a report: dismiss, remove the content (hide a poem, delete a comment), or ban the author
export const RESOLVE_ACTIONS = ['DISMISS', 'REMOVE_CONTENT', 'BAN_USER'] as const;
export type ResolveAction = (typeof RESOLVE_ACTIONS)[number];

/** POST /reports/:id/resolve */
export class ResolveReportDto {
    @IsIn(RESOLVE_ACTIONS)
    action!: ResolveAction;

    // Moderator's note; goes to the log (and becomes the ban reason on a ban)
    @IsOptional()
    @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
    @IsString()
    @MaxLength(500)
    note?: string;
}
