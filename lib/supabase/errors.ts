// Tomás aplica las migraciones a mano: el código tiene que poder correr un rato
// sin una tabla o una columna nueva. Estos chequeos dicen cuándo es ese caso.

export type DbError = { code?: string; message?: string } | null | undefined;

/** 42P01 desde Postgres, PGRST205 desde el schema cache de PostgREST. */
export function isMissingTable(error: DbError): boolean {
  return error?.code === "42P01" || error?.code === "PGRST205";
}

/** 42703 desde Postgres (filtros y selects), PGRST204 desde el schema cache (updates e inserts). */
export function isMissingColumn(error: DbError): boolean {
  return error?.code === "42703" || error?.code === "PGRST204";
}

export function isUniqueViolation(error: DbError): boolean {
  return error?.code === "23505";
}
