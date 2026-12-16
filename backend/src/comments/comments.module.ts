import { Module } from '@nestjs/common';
import { CommentsService } from './comments.service';
import { CommentsController } from './comments.controller';
import { PrismaModule } from 'src/prisma/prisma.module';
import { NotificationsModule } from 'src/notifications/notifications.module';
import { ModerationModule } from 'src/moderation/moderation.module';

@Module({
  // ModerationModule — журнал: удаление чужого комментария модератором записывается туда
  imports: [PrismaModule, NotificationsModule, ModerationModule],
  controllers: [CommentsController],
  providers: [CommentsService],
  exports: [CommentsService],
})
export class CommentsModule {}
