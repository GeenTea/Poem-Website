import { Transform } from 'class-transformer';
import { ArrayMaxSize, ArrayUnique, IsArray, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { EDITABLE_POEM_STATUSES, trim } from './create-poem.dto';
import type { EditablePoemStatus } from './create-poem.dto';

// Same rules as CreatePoemDto, but every field is optional.
// (PartialType from @nestjs/mapped-types would do this, but the package isn't installed.)
export class UpdatePoemDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  title?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(20000)
  content?: string;

  // If an array is passed, the poem's tag set is replaced with exactly that ([] removes all tags)
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @ArrayUnique()
  @IsString({ each: true })
  tagSlugs?: string[];

  @IsOptional()
  @IsIn(EDITABLE_POEM_STATUSES)
  status?: EditablePoemStatus;
}
