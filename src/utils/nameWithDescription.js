/** «NOMBRE - DESCRIPCIÓN» de un insumo, o solo el nombre si no tiene descripción o es la misma (como la web). */
const nameWithDescription = (item) => (item?.description && item.description !== item.name ? `${item.name} - ${item.description}` : (item?.name ?? ''))

export default nameWithDescription
