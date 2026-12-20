import { BadRequestException, PipeTransform } from '@nestjs/common';
import type { ArgumentMetadata } from '@nestjs/common';

/**
 * Optional string query param. Express turns `?q=a&q=b` into an array, which used to
 * reach Prisma and cause a 500; now it's a 400.
 * A pipe rather than a DTO so unknown params are still just ignored.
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
