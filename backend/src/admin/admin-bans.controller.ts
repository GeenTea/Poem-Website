import { Body, Controller, Delete, Param, Post, Req, UseGuards } from '@nestjs/common';
import type { RequestWithUser } from 'src/auth/types/request-with-user';
import { AuthGuard } from 'src/auth/guards/auth.guards';
import { RolesGuard } from 'src/auth/guards/roles.guards';
import { Roles } from 'src/auth/decorators/roles.decorator';
import { AdminBansService } from './admin-bans.service';
import { BanUserDto } from './dto/ban-user.dto';

/**
 * Ban and unban: POST/DELETE /admin/users/:id/ban (moderators and admins). The "who can ban whom" rules live in AdminBansService.
 */
@Controller('admin/users')
@UseGuards(AuthGuard, RolesGuard)
@Roles('MODERATOR', 'ADMIN')
export class AdminBansController {
    constructor(private readonly bans: AdminBansService) {}

    @Post(':id/ban')
    ban(@Param('id') id: string, @Body() dto: BanUserDto, @Req() req: RequestWithUser) {
        return this.bans.ban(req.user.sub, id, dto.reason);
    }

    @Delete(':id/ban')
    unban(@Param('id') id: string, @Req() req: RequestWithUser) {
        return this.bans.unban(req.user.sub, id);
    }
}
