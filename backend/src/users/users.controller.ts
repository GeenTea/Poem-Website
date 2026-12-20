import {
  Controller,
  Header,
  HttpCode,
  HttpStatus,
  Req,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import {
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { UsersService, type UploadedImage } from './users.service';
import { AccountService } from './account.service';
import {
  ChangeEmailDto,
  ChangePasswordDto,
  ChangeUsernameDto,
  DeleteAccountDto,
  VerifyEmailCodeDto,
} from './dto/account.dto';
import { AuthGuard } from 'src/auth/guards/auth.guards';
import type { RequestWithUser } from 'src/auth/types/request-with-user';
import { StrictThrottle } from 'src/common/throttle';

const MAX_AVATAR_BYTES = 2 * 1024 * 1024; // 2 MB

@Controller('users')
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly accountService: AccountService,
  ) {}

  // Own profile. Declared BEFORE '/:id', otherwise 'me' would be treated as an id

  // Name and bio of the current user
  @Patch('/me')
  @UseGuards(AuthGuard)
  updateMe(@Req() req: RequestWithUser, @Body() dto: UpdateProfileDto) {
    return this.usersService.updateMyProfile(req.user.sub, dto);
  }

  // New avatar: multipart/form-data, field "avatar".
  // multer keeps the file in memory (buffer) and rejects files over the limit itself (413).
  @Post('/me/avatar')
  @UseGuards(AuthGuard)
  @UseInterceptors(
    FileInterceptor('avatar', {
      limits: { fileSize: MAX_AVATAR_BYTES, files: 1 },
    }),
  )
  updateMyAvatar(
    @Req() req: RequestWithUser,
    @UploadedFile() file?: UploadedImage,
  ) {
    return this.usersService.updateMyAvatar(req.user.sub, file);
  }

  // Account settings (the /settings page)

  @Patch('/me/password')
  @StrictThrottle(5, 20) // brute-force protection for the current password against a stolen session
  @UseGuards(AuthGuard)
  changePassword(@Req() req: RequestWithUser, @Body() dto: ChangePasswordDto) {
    return this.accountService.changePassword(
      req.user.sub,
      req.user.sessionId,
      dto.currentPassword,
      dto.newPassword,
    );
  }

  @Patch('/me/username')
  @UseGuards(AuthGuard)
  changeUsername(@Req() req: RequestWithUser, @Body() dto: ChangeUsernameDto) {
    return this.accountService.changeUsername(req.user.sub, dto.username);
  }

  // Email change: 1) code to the current email -> 2) verify the code -> 3) new email
  @Post('/me/email/code')
  @StrictThrottle(3, 10) // every call sends an email
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthGuard)
  sendEmailCode(@Req() req: RequestWithUser) {
    return this.accountService.sendEmailCode(req.user.sub);
  }

  @Post('/me/email/verify')
  @StrictThrottle(10, 30)
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthGuard)
  verifyEmailCode(
    @Req() req: RequestWithUser,
    @Body() dto: VerifyEmailCodeDto,
  ) {
    return this.accountService.verifyEmailCode(req.user.sub, dto.code);
  }

  @Patch('/me/email')
  @StrictThrottle(5, 20)
  @UseGuards(AuthGuard)
  changeEmail(@Req() req: RequestWithUser, @Body() dto: ChangeEmailDto) {
    return this.accountService.changeEmail(
      req.user.sub,
      req.user.sessionId,
      dto.emailToken,
      dto.newEmail,
    );
  }

  // My data: poem export and account deletion

  // @Header sets response headers: Content-Disposition: attachment makes the browser download poems.md
  @Get('/me/export')
  @UseGuards(AuthGuard)
  @Header('Content-Type', 'text/markdown; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="poems.md"')
  @Header('Cache-Control', 'no-store')
  exportPoems(@Req() req: RequestWithUser) {
    return this.accountService.exportPoems(req.user.sub);
  }

  // Delete your own account (confirmed with the password). Declared BEFORE DELETE '/:id'
  @Delete('/me')
  @StrictThrottle(5, 20) // the password confirmation needs brute-force protection too
  @UseGuards(AuthGuard)
  deleteMe(@Req() req: RequestWithUser, @Body() dto: DeleteAccountDto) {
    return this.accountService.deleteAccount(req.user.sub, dto.password);
  }

  // Public author profile (no email or passwordHash)
  @Get('/:username/profile')
  getProfile(@Param('username') username: string) {
    return this.usersService.getProfile(username);
  }
}
