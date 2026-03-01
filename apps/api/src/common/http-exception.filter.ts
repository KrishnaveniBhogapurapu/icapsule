import { randomUUID } from 'node:crypto';
import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';

type RequestWithContext = Request & {
  requestId?: string;
  user?: { userId?: string };
};

type ErrorPayload = {
  statusCode: number;
  message: string | string[];
  error?: string;
  timestamp: string;
  path: string;
  requestId: string;
};

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const context = host.switchToHttp();
    const request = context.getRequest<RequestWithContext>();
    const response = context.getResponse<Response>();

    const requestId = this.resolveRequestId(request);
    response.setHeader('x-request-id', requestId);

    const statusCode = exception instanceof HttpException
      ? exception.getStatus()
      : HttpStatus.INTERNAL_SERVER_ERROR;

    const payload = this.buildPayload(exception, statusCode, request, requestId);
    const userId = request.user?.userId ?? 'anonymous';
    const method = request.method;
    const path = request.originalUrl || request.url;
    const message = Array.isArray(payload.message)
      ? payload.message.join('; ')
      : payload.message;

    const logLine = `[${requestId}] request_exception method=${method} path=${path} userId=${userId} status=${statusCode} message=${message}`;

    if (statusCode >= 500) {
      this.logger.error(
        logLine,
        exception instanceof Error ? exception.stack : undefined,
      );
    } else {
      this.logger.warn(logLine);
    }

    response.status(statusCode).json(payload);
  }

  private buildPayload(
    exception: unknown,
    statusCode: number,
    request: Request,
    requestId: string,
  ): ErrorPayload {
    const path = request.originalUrl || request.url;
    const timestamp = new Date().toISOString();

    if (exception instanceof HttpException) {
      const raw = exception.getResponse();

      if (typeof raw === 'string') {
        return {
          statusCode,
          message: raw,
          error: HttpStatus[statusCode] ?? 'Error',
          timestamp,
          path,
          requestId,
        };
      }

      if (raw && typeof raw === 'object') {
        const candidate = raw as Record<string, unknown>;
        const messageValue = candidate.message;
        const errorValue = candidate.error;

        return {
          statusCode,
          message: this.normalizeMessage(messageValue),
          error: typeof errorValue === 'string' ? errorValue : HttpStatus[statusCode] ?? 'Error',
          timestamp,
          path,
          requestId,
        };
      }
    }

    return {
      statusCode,
      message: 'Internal server error',
      error: HttpStatus[statusCode] ?? 'Error',
      timestamp,
      path,
      requestId,
    };
  }

  private normalizeMessage(value: unknown): string | string[] {
    if (typeof value === 'string') {
      return value;
    }

    if (Array.isArray(value)) {
      const filtered = value.filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0);
      return filtered.length > 0 ? filtered : 'Unexpected error';
    }

    return 'Unexpected error';
  }

  private resolveRequestId(request: RequestWithContext) {
    const rawHeader = request.headers['x-request-id'];
    const headerValue = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
    const normalized = typeof headerValue === 'string' ? headerValue.trim() : '';
    const requestId = request.requestId || normalized || randomUUID();
    request.requestId = requestId;
    return requestId;
  }
}
