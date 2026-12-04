import { Module } from '@nestjs/common';
import { PrismaModule } from 'src/prisma/prisma.module';
import { ModerationLogService } from './moderation-log.service';
import { ModerationLogController } from './moderation-log.controller';

// Общее для модерации: журнал действий. exports — чтобы его могли внедрять другие модули
// (AdminModule, ReportsModule): достаточно добавить ModerationModule в их imports.
// Контроллер — GET /moderation/log для админа.
@Module({
    imports: [PrismaModule],
    controllers: [ModerationLogController],
    providers: [ModerationLogService],
    exports: [ModerationLogService],
})
export class ModerationModule {}
