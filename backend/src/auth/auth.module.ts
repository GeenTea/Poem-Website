import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { UsersModule } from 'src/users/users.module';
import { PrismaModule } from 'src/prisma/prisma.module';
import { MailModule } from 'src/mail/mail.module';
import { PasswordResetService } from './password-reset.service';
import { SessionsController } from './sessions/sessions.controller';
import { SessionsService } from './sessions/sessions.service';
import { JWT_ALGORITHM, getJwtSecret } from 'src/common/jwt-secret';
@Module({
  imports: [
    UsersModule,
    // registerAsync: the secret is read when the module is created, not when the file is imported,
    // so .env is guaranteed to be loaded. No secret means the app won't start.
    JwtModule.registerAsync({
      global: true,
      useFactory: () => ({
        secret: getJwtSecret(),
        signOptions: {
          expiresIn: '1h',
          algorithm: JWT_ALGORITHM,
        },
        // HS256 only: a token signed with any other algorithm (e.g. "none") is rejected
        verifyOptions: {
          algorithms: [JWT_ALGORITHM],
        },
      }),
    }),
    PrismaModule,
    MailModule,
  ],
  controllers: [AuthController, SessionsController],
  providers: [AuthService, PasswordResetService, SessionsService],
})
export class AuthModule {}
