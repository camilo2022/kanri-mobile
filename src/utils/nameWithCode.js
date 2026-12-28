/** Código y nombre de una bodega o un color («PT - PRODUCTO TERMINADO»); sin código, solo el nombre. */
export const nameWithCode = (item) => [item?.settings?.code, item?.name].filter(Boolean).join(' - ')
