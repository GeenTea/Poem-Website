import { Module } from '@nestjs/common';
import { PrismaModule } from 'src/prisma/prisma.module';
import { ModerationLogService } from './moderation-log.service';
import { ModerationLogController } from './moderation-log.controller';

// Shared moderation pieces: the action log. It's exported so other modules can inject it
// (AdminModule, ReportsModule): just add ModerationModule to their imports.
// The controller is GET /moderation/log for admins.
@Module({
    imports: [PrismaModule],
    controllers: [ModerationLogController],
    providers: [ModerationLogService],
    exports: [ModerationLogService],
})
export class ModerationModule {}
