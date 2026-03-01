import cookieParser from 'cookie-parser';
import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { getQueueToken } from '@nestjs/bull';
import { createBullBoard } from '@bull-board/api';
import { BullAdapter } from '@bull-board/api/bullAdapter';
import { ExpressAdapter } from '@bull-board/express';
import { Queue } from 'bull';
import { AppModule } from './app.module.js';
import { HttpExceptionFilter } from './common/http-exception.filter.js';
import { RequestLoggingInterceptor } from './common/request-logging.interceptor.js';
import { EMBEDDINGS_QUEUE_NAME } from './embeddings/embeddings.queue.js';

const normalizeOrigin = (value: string) => value.trim().replace(/\/+$/, '');
const bootstrapLogger = new Logger('Bootstrap');

const expandLoopbackAliases = (origin: string) => {
  try {
    const parsed = new URL(origin);
    const variants = new Set<string>([origin]);

    if (parsed.hostname === 'localhost') {
      variants.add(`${parsed.protocol}//127.0.0.1${parsed.port ? `:${parsed.port}` : ''}`);
    }
    if (parsed.hostname === '127.0.0.1') {
      variants.add(`${parsed.protocol}//localhost${parsed.port ? `:${parsed.port}` : ''}`);
    }

    return [...variants].map((value) => normalizeOrigin(value));
  } catch {
    return [normalizeOrigin(origin)];
  }
};

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService);
  const allowedOrigins = config
    .get<string>('WEB_ORIGIN', 'http://localhost:3000,http://127.0.0.1:3000')
    .split(',')
    .flatMap((entry) => expandLoopbackAliases(entry))
    .filter(Boolean);

  app.use(cookieParser());
  app.enableCors({
    origin: (
      origin: string | undefined,
      callback: (error: Error | null, allow?: boolean) => void,
    ) => {
      if (!origin) {
        callback(null, true);
        return;
      }

      const incoming = normalizeOrigin(origin);
      if (allowedOrigins.includes(incoming)) {
        callback(null, true);
        return;
      }

      callback(new Error(`CORS origin not allowed: ${origin}`), false);
    },
    credentials: true,
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );
  app.useGlobalInterceptors(new RequestLoggingInterceptor());
  app.useGlobalFilters(new HttpExceptionFilter());

  const embeddingsQueue = app.get<Queue>(getQueueToken(EMBEDDINGS_QUEUE_NAME));
  const serverAdapter = new ExpressAdapter();
  const configuredDashboardPath = config.get<string>('QUEUE_DASHBOARD_PATH', '/admin/queues').trim();
  const queueDashboardPath = configuredDashboardPath.startsWith('/')
    ? configuredDashboardPath
    : `/${configuredDashboardPath}`;
  serverAdapter.setBasePath(queueDashboardPath);
  createBullBoard({
    queues: [new BullAdapter(embeddingsQueue)],
    serverAdapter,
  });
  app.use(queueDashboardPath, serverAdapter.getRouter());

  const port = config.get<number>('API_PORT', 3001);
  await app.listen(port);
  bootstrapLogger.log(`API listening on http://localhost:${port}`);
  bootstrapLogger.log(`Queue dashboard: http://localhost:${port}${queueDashboardPath}`);
}

void bootstrap();
