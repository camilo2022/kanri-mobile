import BootTypesService from '../../services/boot_types.service'
import CategoriesService from '../../services/categories.service'
import CollectionsService from '../../services/collections.service'
import GarmentTypesService from '../../services/garment_types.service'
import GroupsService from '../../services/groups.service'
import TrademarksService from '../../services/trademarks.service'
import WashTonesService from '../../services/wash_tones.service'
import { catalogOptions } from '../../hooks/useListFilters'

/** Filtros por columna de productos (products/List.js de la web; claves de Product::filterable_columns()). */
const SOURCES = {
  trademark: { service: TrademarksService, list: 'trademarks' },
  group: { service: GroupsService, list: 'groups' },
  category: { service: CategoriesService, list: 'categories' },
  technical_sheet_collection: { service: CollectionsService, list: 'collections' },
  technical_sheet_garment_type: { service: GarmentTypesService, list: 'garment_types' },
  technical_sheet_wash_tone: { service: WashTonesService, list: 'wash_tones' },
  technical_sheet_boot_type: { service: BootTypesService, list: 'boot_types' },
}

// El backend guarda "En revision" sin tilde; en pantalla se muestra bien escrito
const STATUS_OPTIONS = [
  { label: 'Pendiente', value: 'Pendiente' },
  { label: 'En revisión', value: 'En revision' },
  { label: 'Aprobado', value: 'Aprobado' },
  { label: 'Cancelado', value: 'Cancelado' },
]

export const PRODUCT_FILTER_FIELDS = [
  { key: 'trademark', label: 'Marca' },
  { key: 'group', label: 'Grupo' },
  { key: 'category', label: 'Categoría' },
  { key: 'technical_sheet_collection', label: 'Colección' },
  { key: 'technical_sheet_garment_type', label: 'Tipo de prenda' },
  { key: 'technical_sheet_wash_tone', label: 'Tono de lavado' },
  { key: 'technical_sheet_boot_type', label: 'Tipo de bota' },
  { key: 'technical_sheet_status', label: 'Estado de la ficha' },
]

export const fetchProductFilterOptions = async (key) =>
  key === 'technical_sheet_status' ? STATUS_OPTIONS : catalogOptions(SOURCES[key].service, SOURCES[key].list)
