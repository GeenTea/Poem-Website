import {
  Controller,
  Req,
  Patch,
  Param,
  Body,
  Get,
  Query,
} from '@nestjs/common';
import { AdminUsersService } from './admin-users.service';
import { Roles } from 'src/auth/decorators/roles.decorator';
import { UseGuards } from '@nestjs/common';
import { AuthGuard } from 'src/auth/guards/auth.guards';
import { RolesGuard } from 'src/auth/guards/roles.guards';
import type { RequestWithUser } from 'src/auth/types/request-with-user';
import { ChangeRoleDto } from './dto/change-role.dto';
import { SearchUsersQueryDto } from './dto/search-users-query.dto';

/**
 * User management for moderators and admins. All routes live under /admin/users; ban/unban is in admin-bans.controller.ts.
 */
@Controller('admin/users')
@UseGuards(AuthGuard, RolesGuard)
export class AdminUsersController {
  constructor(private readonly adminUsers: AdminUsersService) {}

  @Patch(':id/role')
  @Roles('ADMIN')
  changeRole(
    @Param('id') id: string,
    @Body() dto: ChangeRoleDto,
    @Req() req: RequestWithUser,
  ) {
    return this.adminUsers.changeRole(req.user.sub, id, dto.role);
  }

  @Get()
  @Roles('ADMIN', 'MODERATOR')
  async getUsers(
    @Query() query: SearchUsersQueryDto,
    @Req() req: RequestWithUser,
  ) {
    // The service needs the role: searching by email is allowed for ADMIN only
    const role = await this.adminUsers.getRequesterRole(req.user.sub);
    return this.adminUsers.searchUsers(query, role);
  }
}
