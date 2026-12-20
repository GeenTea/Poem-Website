// One username rule for both registration and the settings change.
// The username ends up in the profile URL (/authors/<username>), so only "safe" characters.
export const USERNAME_PATTERN = /^[a-z0-9_.]{3,20}$/;
export const USERNAME_RULE_MESSAGE =
    'Username must be 3–20 characters: latin letters, digits, "_" and "."';

/** Normalizes to the stored form: trimmed and lowercase */
export const normalizeUsername = ({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value;
