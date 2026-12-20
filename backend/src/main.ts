// .env goes first: the modules below read process.env (CommonJS requires run in order)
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
  // Check JWT_SECRET before creating the app: a missing secret (or a short one in production)
  // stops the server at startup instead of failing later on the first login
  getJwtSecret();

  // NestExpressApplication gives us useStaticAssets
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  // On Railway there is exactly one proxy (edge) in front of the app, and it appends the client address
  // to X-Forwarded-For. 'trust proxy' = 1 trusts only that hop: req.ip becomes the address that
  // reached the edge (Vercel or the client), and anything the client wrote in X-Forwarded-For is ignored.
  // Without it req.ip would be Railway's proxy address for everyone and rate limits would hit all users at once.
  // Locally there is no proxy, so this has no effect.
  app.set('trust proxy', 1);

  // Don't advertise Express (helmet also removes this header)
  app.disable('x-powered-by');

  // Security headers. The backend serves only JSON and images, so the CSP is as strict as possible.
  // crossOriginResourcePolicy: 'cross-origin' because the site loads /uploads avatars from another domain
  // (Next server and next/image); the default 'same-origin' could make browsers block them.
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

  // Uploaded files (avatars): backend/uploads/... -> http://localhost:3001/uploads/...
  // nosniff stops browsers from guessing the file type (an image won't be executed as HTML/JS)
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
