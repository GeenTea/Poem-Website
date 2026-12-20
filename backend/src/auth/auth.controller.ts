import {
  Body,
  Controller,
  Post,
  UseGuards,
  HttpCode,
  HttpStatus,
  Req,
  Get,
} from '@nestjs/common';
import { RegisterDto } from './dto/register.dto';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { AuthGuard } from './guards/auth.guards';
import type { Request } from 'express';
import type { RequestWithUser } from './types/request-with-user';
import { getClientInfo } from './client-info';
import { RefreshDto } from './dto/refresh.dto';
import { StrictThrottle } from 'src/common/throttle';

// Types used to live here; the re-export keeps old imports (likes.controller) working
export type { JwtPayload, RequestWithUser } from './types/request-with-user';
import { PasswordResetService } from './password-reset.service';
import {
  ForgotPasswordDto,
  ResetPasswordDto,
  VerifyResetCodeDto,
} from './dto/password-reset.dto';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly passwordReset: PasswordResetService,
  ) {}

  // Password recovery (no login required)

  // Step 1: email a code. The response is always the same so we don't reveal whether an account exists
  @HttpCode(HttpStatus.OK)
  @Post('password/forgot')
  @StrictThrottle(5, 20) // per-IP limit; the daily per-account limit is in PasswordResetService
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.passwordReset.forgot(dto.email);
  }

  // Step 2: check the code and get a one-time resetToken
  @HttpCode(HttpStatus.OK)
  @Post('password/verify')
  @StrictThrottle(10, 30) // brute-force protection for the 6-digit code
  verifyResetCode(@Body() dto: VerifyResetCodeDto) {
    return this.passwordReset.verify(dto.email, dto.code);
  }

  // Step 3: set a new password and get new tokens (the user is logged in right away)
  @HttpCode(HttpStatus.OK)
  @Post('password/reset')
  @StrictThrottle(5, 20)
  resetPassword(@Body() dto: ResetPasswordDto, @Req() req: Request) {
    return this.passwordReset.reset(
      dto.resetToken,
      dto.password,
      getClientInfo(req),
    );
  }

  @HttpCode(HttpStatus.OK)
  @Post('register')
  @StrictThrottle(5, 20) // argon2.hash is CPU-heavy, plus protection against account spam
  register(@Body() dto: RegisterDto, @Req() req: Request) {
    return this.authService.register(dto, getClientInfo(req));
  }

  @HttpCode(HttpStatus.OK)
  @Post('login')
  @StrictThrottle(10, 50) // password brute-force protection
  login(@Body() dto: LoginDto, @Req() req: Request) {
    return this.authService.login(dto, getClientInfo(req));
  }

  // New accessToken from a refreshToken (the frontend's proxy.ts sends it when the old one expires)
  @HttpCode(HttpStatus.OK)
  @Post('refresh')
  refresh(@Body() dto: RefreshDto) {
    return this.authService.refresh(dto.refreshToken);
  }

  @HttpCode(HttpStatus.OK)
  @Post('/logout')
  @UseGuards(AuthGuard)
  logout(@Req() req: RequestWithUser) {
    return this.authService.logout(req.user.sub, req.user.sessionId);
  }

  @Get('/me')
  @UseGuards(AuthGuard)
  me(@Req() req: RequestWithUser) {
    return this.authService.me(req.user.sub);
  }
}
