import { randomUUID } from 'node:crypto';
import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import { Observable, tap } from 'rxjs';
import type { Request, Response } from 'express';

type RequestWithContext = Request & {
  requestId?: string;
  user?: { userId?: string };
};

@Injectable()
export class RequestLoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger(RequestLoggingInterceptor.name);

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') {
      return next.handle();
    }

    const request = context.switchToHttp().getRequest<RequestWithContext>();
    const response = context.switchToHttp().getResponse<Response>();
    const requestId = this.resolveRequestId(request);
    const method = request.method;
    const path = request.originalUrl || request.url;
    const userId = request.user?.userId ?? 'anonymous';
    const start = Date.now();

    response.setHeader('x-request-id', requestId);
    this.logger.log(`[${requestId}] request_started method=${method} path=${path} userId=${userId}`);

    return next.handle().pipe(
      tap(() => {
        const durationMs = Date.now() - start;
        this.logger.log(
          `[${requestId}] request_completed method=${method} path=${path} status=${response.statusCode} durationMs=${durationMs}`,
        );
      }),
    );
  }

  private resolveRequestId(request: RequestWithContext) {
    const rawHeader = request.headers['x-request-id'];
    const headerValue = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
    const normalized = typeof headerValue === 'string' ? headerValue.trim() : '';
    const requestId = normalized || randomUUID();
    request.requestId = requestId;
    return requestId;
  }
}
