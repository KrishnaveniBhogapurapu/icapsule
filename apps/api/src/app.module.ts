import helmet from 'helmet';
import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { BullModule } from '@nestjs/bull';
import { ConfigModule } from '@nestjs/config';
import { ConfigService } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuthModule } from './auth/auth.module.js';
import { CapsulesModule } from './capsules/capsules.module.js';
import { ChatModule } from './chat/chat.module.js';
import { DatabaseModule } from './database/database.module.js';
import { EmbeddingsModule } from './embeddings/embeddings.module.js';
import { ItemsModule } from './items/items.module.js';
import { PineconeModule } from './pinecone/pinecone.module.js';
import { ProgressModule } from './progress/progress.module.js';
import { SearchModule } from './search/search.module.js';
import { UsersModule } from './users/users.module.js';

const buildRedisOptions = (config: ConfigService) => {
  const redisUrl = config.get<string>('REDIS_URL')?.trim();
  const redisTlsFlag = config.get<string>('REDIS_TLS', 'false').toLowerCase() === 'true';
  const maxRetriesPerRequest = Number(config.get<string>('REDIS_MAX_RETRIES_PER_REQUEST', '1'));

  if (redisUrl) {
    const parsed = new URL(redisUrl);
    const dbValue = parsed.pathname?.replace('/', '').trim();
    const isTls = parsed.protocol === 'rediss:' || redisTlsFlag;

    return {
      host: parsed.hostname,
      port: parsed.port ? Number(parsed.port) : 6379,
      username: parsed.username ? decodeURIComponent(parsed.username) : undefined,
      password: parsed.password ? decodeURIComponent(parsed.password) : undefined,
      db: dbValue ? Number(dbValue) : 0,
      tls: isTls ? {} : undefined,
      maxRetriesPerRequest,
      connectTimeout: Number(config.get<string>('REDIS_CONNECT_TIMEOUT_MS', '5000')),
      enableReadyCheck: false,
    };
  }

  return {
    host: config.get<string>('REDIS_HOST', '127.0.0.1'),
    port: Number(config.get<string>('REDIS_PORT', '6379')),
    username: config.get<string>('REDIS_USERNAME') || undefined,
    password: config.get<string>('REDIS_PASSWORD') || undefined,
    db: Number(config.get<string>('REDIS_DB', '0')),
    tls: redisTlsFlag ? {} : undefined,
    maxRetriesPerRequest,
    connectTimeout: Number(config.get<string>('REDIS_CONNECT_TIMEOUT_MS', '5000')),
    enableReadyCheck: false,
  };
};

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['../../.env', '.env'],
    }),
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        redis: buildRedisOptions(config),
        prefix: 'icapsule',
      }),
    }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 60 }]),
    DatabaseModule,
    UsersModule,
    AuthModule,
    CapsulesModule,
    ItemsModule,
    ProgressModule,
    PineconeModule,
    EmbeddingsModule,
    ChatModule,
    SearchModule,
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(helmet()).forRoutes('*');
  }
}
