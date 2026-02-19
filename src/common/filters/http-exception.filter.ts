import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { Prisma } from '@prisma/client';

interface ErrorResponse {
  statusCode: number;
  timestamp: string;
  path: string;
  method: string;
  message: string | string[];
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let status: number = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'Internal server error';

    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      this.logger.error(
        `Prisma error: ${exception.code} - ${exception.message}`,
        exception.stack,
      );

      switch (exception.code) {
        case 'P2002': 
          status = HttpStatus.CONFLICT;
          message = 'Resource already exists';
          break;

        case 'P2025': 
          status = HttpStatus.NOT_FOUND;
          message = 'Resource not found';
          break;

        case 'P2003': 
          status = HttpStatus.BAD_REQUEST;
          message = 'Invalid reference to related resource';
          break;

        default:
          status = HttpStatus.BAD_REQUEST;
          message = 'Database error';
      }
    } else if (exception instanceof Prisma.PrismaClientValidationError) {
      this.logger.error(
        `Prisma validation error: ${exception.message}`,
        exception.stack,
      );

      status = HttpStatus.BAD_REQUEST;
      message = 'Invalid data provided';
    } else if (exception instanceof Prisma.PrismaClientInitializationError) {
      this.logger.error(
        `Prisma initialization error: ${exception.message}`,
        exception.stack,
      );

      status = HttpStatus.INTERNAL_SERVER_ERROR;
      message = 'Database connection error';
    }

    else if (exception instanceof HttpException) {
      status = exception.getStatus();
      const exceptionResponse = exception.getResponse();

      if (typeof exceptionResponse === 'string') {
        message = exceptionResponse;
      } else if (
        typeof exceptionResponse === 'object' &&
        exceptionResponse !== null
      ) {
        const resp = exceptionResponse as Record<string, unknown>;
        message = (resp.message as string | string[]) ?? exception.message;
      }
    }

    else if (exception instanceof Error) {
      this.logger.error(exception.message, exception.stack);
      message = 'Internal server error';
    }

    else {
      this.logger.error('Unknown error occurred', String(exception));
    }

    const errorResponse: ErrorResponse = {
      statusCode: status,
      timestamp: new Date().toISOString(),
      path: request.url,
      method: request.method,
      message,
    };

    response.status(status).json(errorResponse);
  }
}