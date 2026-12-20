import { Module } from '@nestjs/common';
import { CommentsService } from './comments.service';
import { CommentsController } from './comments.controller';
import { PrismaModule } from 'src/prisma/prisma.module';
import { NotificationsModule } from 'src/notifications/notifications.module';
import { ModerationModule } from 'src/moderation/moderation.module';

@Module({
  // ModerationModule is the log: a moderator deleting someone's comment is recorded there
  imports: [PrismaModule, NotificationsModule, ModerationModule],
  controllers: [CommentsController],
  providers: [CommentsService],
  exports: [CommentsService],
})
export class CommentsModule {}
