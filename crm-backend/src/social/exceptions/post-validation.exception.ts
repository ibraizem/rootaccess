import { HttpException, HttpStatus } from '@nestjs/common';

export class PostValidationException extends HttpException {
  constructor(details: { provider: string; name: string; error: string }) {
    super(
      { message: 'Post validation failed', ...details },
      HttpStatus.BAD_REQUEST,
    );
  }
}
