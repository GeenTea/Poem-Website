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
 * Управление пользователями для модераторов и админа. Все маршруты начинаются с /admin/users.
 *
 * Сюда добавляются (см. docs/plans/moderation-admin-plan.md):
 *   - задача C (владелец): PATCH /admin/users/:id/role — только ADMIN
 *   - задача D (владелец): GET  /admin/users?q=&page=&limit= — MODERATOR и ADMIN
 *
 * Бан (POST/DELETE /admin/users/:id/ban) — в отдельном admin-bans.controller.ts (часть A, Claude),
 * чтобы мы не правили одни и те же файлы одновременно.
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
    // Роль нужна сервису: поиск по email — только для ADMIN
    const role = await this.adminUsers.getRequesterRole(req.user.sub);
    return this.adminUsers.searchUsers(query, role);
  }
}
