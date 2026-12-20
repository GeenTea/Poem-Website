import { Module } from '@nestjs/common';
import { PrismaModule } from 'src/prisma/prisma.module';
import { ModerationModule } from 'src/moderation/moderation.module';
import { AdminUsersController } from './admin-users.controller';
import { AdminUsersService } from './admin-users.service';
import { AdminBansController } from './admin-bans.controller';
import { AdminBansService } from './admin-bans.service';

@Module({
    imports: [PrismaModule, ModerationModule],
    controllers: [AdminUsersController, AdminBansController],
    providers: [AdminUsersService, AdminBansService],
    // AdminBansService is used by report resolution to ban from a report
    exports: [AdminBansService],
})
export class AdminModule {}
