// Email храним в нижнем регистре и без пробелов по краям: «Eli@Test.dev » и «eli@test.dev» —
// один и тот же адрес. Старые записи могли сохраниться в другом регистре, поэтому поиск
// по email всё равно идёт без учёта регистра (mode: 'insensitive').

export const normalizeEmail = (value: string) => value.trim().toLowerCase();

/** Для @Transform в DTO: строку нормализуем, остальное оставляем валидаторам */
export const normalizeEmailTransform = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? normalizeEmail(value) : value;
