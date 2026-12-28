/**
 * Motivo real de un error de la API: el primer mensaje de `errors` (un 422 como "La zona tiene subzonas activas…" llega
 * en `errors.id`, que no tiene campo en pantalla) y, si no hay, el mensaje general.
 */
export const errorReason = (error, fallback = 'No se pudo completar la acción') =>
  Object.values(error?.errors ?? {}).flat()[0] ?? error?.error?.message ?? error?.message ?? fallback
