import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from 'src/auth/guards/auth.guards';
import { RolesGuard } from 'src/auth/guards/roles.guards';
import { Roles } from 'src/auth/decorators/roles.decorator';
import { ModerationLogService } from './moderation-log.service';
import { GetModerationLogQueryDto } from './dto/get-moderation-log-query.dto';

@Controller('moderation')
export class ModerationLogController {
    constructor(private readonly moderationLog: ModerationLogService) {}

    // Moderation log, admin only. ?page=&limit= returns { items, total, page, limit }, newest first
    @Get('log')
    @UseGuards(AuthGuard, RolesGuard)
    @Roles('ADMIN')
    getLog(@Query() query: GetModerationLogQueryDto) {
        return this.moderationLog.list(query.page, query.limit);
    }
}
