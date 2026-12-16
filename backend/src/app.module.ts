import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { ClientIpThrottlerGuard, THROTTLER_OPTIONS } from './common/throttle';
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
  imports: [
    // Лимиты частоты запросов для всех маршрутов (см. common/throttle.ts)
    ThrottlerModule.forRoot(THROTTLER_OPTIONS),
    PoemsModule,
    UsersModule,
    AuthModule,
    PrismaModule,
    TagsModule,
    LikesModule,
    CommentsModule,
    FollowsModule,
    NotificationsModule,
    ReportsModule,
    ModerationModule,
    AdminModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    // Глобальный guard: проверяет лимиты на каждом запросе, при превышении — 429
    { provide: APP_GUARD, useClass: ClientIpThrottlerGuard },
  ],
})
export class AppModule {}
