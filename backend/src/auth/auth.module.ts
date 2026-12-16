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
    // registerAsync: секрет читается при создании модуля, а не при импорте файла —
    // .env к этому моменту точно загружен. Нет секрета → приложение не стартует.
    JwtModule.registerAsync({
      global: true,
      useFactory: () => ({
        secret: getJwtSecret(),
        signOptions: {
          expiresIn: '1h',
          algorithm: JWT_ALGORITHM,
        },
        // Принимаем только HS256 — токен с другим алгоритмом (например, "none") отклоняется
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
