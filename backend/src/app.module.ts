import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PoemsModule } from './poems/poems.module';
import { UsersModule } from './users/users.module';
import { AuthModule } from './auth/auth.module';
import { PrismaModule } from './prisma/prisma.module';
import { TagsModule } from './tags/tags.module';
import { LikesModule } from './likes/likes.module';
import { CommentsModule } from './comments/comments.module';
import { FollowsModule } from './follows/follows.module';
import { NotificationsModule } from './notifications/notifications.module';
import { ReportsModule } from './reports/reports.module';
import { ModerationModule } from './moderation/moderation.module';
import { AdminModule } from './admin/admin.module';
@Module({
  imports: [PoemsModule, UsersModule, AuthModule,PrismaModule, TagsModule, LikesModule, CommentsModule, FollowsModule, NotificationsModule, ReportsModule, ModerationModule, AdminModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
