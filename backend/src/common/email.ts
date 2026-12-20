// Emails are stored lowercase and trimmed: "Eli@Test.dev " and "eli@test.dev" are
// the same address. Old rows may have been saved in another case, so email lookups
// are still case-insensitive (mode: 'insensitive').

export const normalizeEmail = (value: string) => value.trim().toLowerCase();

/** For @Transform in DTOs: normalize strings, leave everything else to the validators */
export const normalizeEmailTransform = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? normalizeEmail(value) : value;
