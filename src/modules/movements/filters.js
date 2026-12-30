import CategoriesService from '../../services/categories.service'
import CollectionsService from '../../services/collections.service'
import ColorsService from '../../services/colors.service'
import GarmentTypesService from '../../services/garment_types.service'
import TrademarksService from '../../services/trademarks.service'
import { catalogOptions, fixedOptions } from '../../hooks/useListFilters'

/** Filtros por columna de movimientos (movements/List.js de la web; claves de Movement::filterable_columns()). */
const SOURCES = {
  trademark: { service: TrademarksService, list: 'trademarks' },
  category: { service: CategoriesService, list: 'categories' },
  collection: { service: CollectionsService, list: 'collections' },
  garment_type: { service: GarmentTypesService, list: 'garment_types' },
  color: { service: ColorsService, list: 'colors' },
}

export const MOVEMENT_FILTER_FIELDS = [
  { key: 'process', label: 'Proceso' },
  { key: 'trademark', label: 'Marca' },
  { key: 'collection', label: 'Colección' },
  { key: 'garment_type', label: 'Tipo de prenda' },
  { key: 'color', label: 'Color' },
  { key: 'category', label: 'Categoría' },
  { key: 'destination', label: 'Destino' },
  { key: 'status', label: 'Estado' },
]

// Va fuera de `filters`, como parámetro propio (with_stock)
export const MOVEMENT_FILTER_TOGGLES = [{ key: 'with_stock', label: 'Solo con inventario' }]

/** @param {Array} processes - procesos del usuario: solo ve movimientos de los suyos */
export const fetchMovementFilterOptions = async (key, processes) => {
  if (key === 'process') return (processes ?? []).map((process) => ({ label: process.name, value: process.id }))
  if (key === 'destination') return fixedOptions(['NACIONAL', 'MEDELLIN', 'STARA'])
  if (key === 'status') return fixedOptions(['Ingreso', 'Salida', 'Movimiento'])
  // La colección lleva su descripción; lo demás, su código adelante (si tiene)
  const label = (item) => (key === 'collection' ? [item.name, item.description] : [item.settings?.code, item.name]).filter(Boolean).join(' - ')
  return catalogOptions(SOURCES[key].service, SOURCES[key].list, label)
}
