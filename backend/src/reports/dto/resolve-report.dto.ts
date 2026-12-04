import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

// Чем закончить жалобу: отклонить, убрать контент (стих — скрыть, комментарий — удалить), забанить автора
export const RESOLVE_ACTIONS = ['DISMISS', 'REMOVE_CONTENT', 'BAN_USER'] as const;
export type ResolveAction = (typeof RESOLVE_ACTIONS)[number];

/** POST /reports/:id/resolve */
export class ResolveReportDto {
    @IsIn(RESOLVE_ACTIONS)
    action!: ResolveAction;

    // Заметка модератора — попадёт в журнал (а при бане станет причиной бана)
    @IsOptional()
    @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
    @IsString()
    @MaxLength(500)
    note?: string;
}
