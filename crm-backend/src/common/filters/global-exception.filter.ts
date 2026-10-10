import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { Prisma } from "@prisma/client";

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message = "Internal server error";
    let error = "Error";

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const errorResponse = exception.getResponse();
      if (typeof errorResponse === "string") {
        message = errorResponse;
        error = exception.name;
      } else {
        message = (errorResponse as any).message || exception.message;
        error = (errorResponse as any).error || exception.name;
      }
    } else if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      status = HttpStatus.BAD_REQUEST;
      error = "Prisma Error";
      switch (exception.code) {
        case "P2002":
          message = `Unique constraint failed on the field: ${exception.meta?.target}`;
          break;
        case "P2025":
          message = `Record to update or delete does not exist.`;
          break;
        default:
          message = "An error occurred with the database.";
          break;
      }
    } else if (exception instanceof Error) {
      // Checking for better-auth errors by looking at the name
      if (
        exception.name === "InvalidCredentialsError" ||
        exception.name === "UserNotFoundError"
      ) {
        status = HttpStatus.UNAUTHORIZED;
        error = exception.name;
        message = exception.message;
      } else {
        error = exception.name;
        message = exception.message;
      }
    }

    // In production, you might want to log the full exception
    // For now, we log it to the console
    console.error(exception);

    response.status(status).json({
      statusCode: status,
      error: error,
      message: message,
      timestamp: new Date().toISOString(),
      path: request.url,
    });
  }
}
