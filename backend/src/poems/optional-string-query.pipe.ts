import { BadRequestException, PipeTransform } from '@nestjs/common';
import type { ArgumentMetadata } from '@nestjs/common';

/**
 * Необязательный строковый query-параметр. `?q=a&q=b` Express отдаёт массивом —
 * без проверки он доходил до Prisma и давал 500; теперь это 400.
 * Пайп (а не DTO) — чтобы незнакомые параметры по-прежнему просто игнорировались.
 */
export class OptionalStringQueryPipe implements PipeTransform<
  unknown,
  string | undefined
> {
  constructor(private readonly maxLength = 200) {}

  transform(value: unknown, metadata: ArgumentMetadata): string | undefined {
    if (value === undefined) return undefined;
    if (typeof value !== 'string') {
      throw new BadRequestException(
        `Query parameter "${metadata.data}" must be a single string`,
      );
    }
    if (value.length > this.maxLength) {
      throw new BadRequestException(
        `Query parameter "${metadata.data}" is too long`,
      );
    }
    return value;
  }
}
