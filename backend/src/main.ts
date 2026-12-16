// Первым делом — .env: модули ниже читают process.env (в CommonJS require выполняются по порядку)
import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { UPLOADS_DIR } from './common/uploads';
import { getJwtSecret } from './common/jwt-secret';
import { env } from 'node:process';
import type { ServerResponse } from 'node:http';

async function bootstrap() {
  // Проверяем JWT_SECRET до создания приложения: нет секрета (или он короткий в production) —
  // сервер не стартует, а не падает потом на первом входе
  getJwtSecret();

  // NestExpressApplication — чтобы был useStaticAssets
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  // На Railway перед приложением ровно один прокси (edge), он дописывает адрес клиента
  // в X-Forwarded-For. 'trust proxy' = 1 — доверяем только этому одному звену: req.ip
  // станет адресом, с которого пришли на edge (Vercel или клиент), а то, что клиент сам
  // написал в X-Forwarded-For, игнорируется. Без этого req.ip у всех был бы адрес прокси
  // Railway, и лимиты запросов срабатывали бы на всех сразу. Локально прокси нет — ни на что не влияет.
  app.set('trust proxy', 1);

  // Не сообщаем, что сервер на Express (helmet тоже убирает этот заголовок)
  app.disable('x-powered-by');

  // Заголовки безопасности. Бэкенд отдаёт только JSON и картинки, поэтому CSP максимально строгий.
  // crossOriginResourcePolicy: 'cross-origin' — аватары с /uploads загружает сайт с другого домена
  // (сервер Next и next/image); со значением по умолчанию 'same-origin' браузер мог бы их заблокировать.
  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: {
          defaultSrc: ["'none'"],
          frameAncestors: ["'none'"],
          baseUri: ["'none'"],
          formAction: ["'none'"],
        },
      },
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  // Загруженные файлы (аватары): backend/uploads/... → http://localhost:3001/uploads/...
  // nosniff — браузер не будет «угадывать» тип файла (картинку не исполнит как HTML/JS)
  app.useStaticAssets(UPLOADS_DIR, {
    prefix: '/uploads/',
    index: false,
    dotfiles: 'deny',
    setHeaders: (res: ServerResponse) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
    },
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.enableCors({
    origin: env.FRONTEND_URL ?? 'http://localhost:3000',
    credentials: true,
  });

  await app.listen(process.env.PORT ?? 3001);
}
void bootstrap();
