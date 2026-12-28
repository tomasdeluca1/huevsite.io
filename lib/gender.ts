// Género opcional del perfil. null = no lo cargó o prefiere no decirlo. Nunca
// se muestra ni se infiere del nombre.

export const GENDERS = ["male", "female"] as const;

export type Gender = (typeof GENDERS)[number];

/** Cualquier valor que no sea 'male' o 'female' vuelve como null. */
export function normalizeGender(value: unknown): Gender | null {
  return (GENDERS as readonly unknown[]).includes(value) ? (value as Gender) : null;
}
