/**
 * Tipos de bloque que ya no existen en el producto. Las filas siguen en la base
 * (no se borra nada): se filtran al leer para que el perfil y el editor no los rendericen.
 *
 * - ecosystem: listaba los sub-sitios del builder, que se sacaron de huevsite.
 */
export const RETIRED_BLOCK_TYPES: readonly string[] = ["ecosystem"];

export function isRetiredBlockType(type: string | null | undefined): boolean {
  return !!type && RETIRED_BLOCK_TYPES.includes(type);
}
