import { Transform } from 'class-transformer';
import { ArrayMaxSize, ArrayUnique, IsArray, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

// Trim before validation: "   " becomes "" and fails MinLength(1)
export const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

// Through the API you can only save a draft or publish.
// ARCHIVED (hiding) has its own hide/unhide endpoints.
export const EDITABLE_POEM_STATUSES = ['DRAFT', 'PUBLISHED'] as const;
export type EditablePoemStatus = (typeof EDITABLE_POEM_STATUSES)[number];

export class CreatePoemDto {
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  title!: string;

  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(20000)
  content!: string;

  // The author is no longer sent in the body; it comes from the token (req.user.sub)
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @ArrayUnique()
  @IsString({ each: true })
  tagSlugs?: string[];

  @IsIn(EDITABLE_POEM_STATUSES)
  status!: EditablePoemStatus;
}
