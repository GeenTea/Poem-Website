import { Module } from '@nestjs/common';
import { ReportsService } from './reports.service';
import { PrismaModule} from '../prisma/prisma.module';
import { ReportsController } from './reports.controller';
import { NotificationsModule } from 'src/notifications/notifications.module';
import { ModerationModule } from 'src/moderation/moderation.module';
import { AdminModule } from 'src/admin/admin.module';

@Module({
  providers: [ReportsService],
  controllers: [ReportsController],
  // ModerationModule — журнал; AdminModule — AdminBansService для бана по жалобе
  imports: [PrismaModule, NotificationsModule, ModerationModule, AdminModule],
})
export class ReportsModule {}
