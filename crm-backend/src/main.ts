import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";
import cookieParser from "cookie-parser";
import { ValidationPipe } from "@nestjs/common";
import { json, urlencoded } from "express";
import { GlobalExceptionFilter } from "./common/filters/global-exception.filter";
import { ConfigService } from "@nestjs/config";
import { IoAdapter } from '@nestjs/platform-socket.io';

import { Logger } from 'nestjs-pino';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { rawBody: true });
  app.enableShutdownHooks();
  // app.useLogger(app.get(Logger));
  const configService = app.get(ConfigService);
  const port = configService.get<number>("PORT");
  const frontendUrl = configService.get<string>("BETTER_AUTH_URL");

  // CORS — accepte toute origine locale/LAN en dev
  app.enableCors({
    origin: (origin, callback) => {
      if (!origin || /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?$/.test(origin)) {
        callback(null, true);
      } else {
        callback(new Error("Not allowed by CORS"));
      }
    },
    credentials: true,
  });

  // IoAdapter pour Socket.IO (chat interne)
  app.useWebSocketAdapter(new IoAdapter(app));

  // Cookie parser nécessaire pour Better-Auth
  app.use(cookieParser());
  app.use(json({ limit: '10mb' }));
  app.use(urlencoded({ limit: '10mb', extended: true }));

  // Préfixe global pour l'API
  app.setGlobalPrefix('api', {
    exclude: ['webhooks/(.*)'],
  });

  // Global Pipes and Filters
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalFilters(new GlobalExceptionFilter());

  await app.listen(port);
  console.log(`✅ Server is running on http://localhost:${port}`);
}
bootstrap();
