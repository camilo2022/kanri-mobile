import { supplyTypesService } from '../../../services/supplyTypes.service'
import { dataGet } from '../helpers'

/**
 * Filtros por columna de los insumos (supplyTypes/supplies/List.js de la web): uno por cada campo de lista
 * (selectdinamic) del formulario del tipo de insumo, las mismas claves de Supply::filterable_columns().
 */
export const supplyFilterFields = (supplyType) =>
  (supplyType?.settings?.form ?? [])
    .filter((field) => field.type === 'selectdinamic')
    .map((field) => ({ key: field.field, label: field.label.charAt(0) + field.label.slice(1).toLowerCase() }))

/** @param {Object} models - `model_types` de supply_types/find: la url y el texto de las opciones de cada modelo */
export const fetchSupplyFilterOptions = async (key, supplyType, models) => {
  const field = supplyType.settings.form.find((item) => item.field === key)
  const [list, source] = Object.entries(models).find(([, item]) => item.model === field.model)
  const param = field.param || source.param
  const parent = Object.values(models).find((item) => item.model === param)
  const response = await supplyTypesService.catalog(parent ? source.url.replace(`{${parent.field}}`, field[parent.field]) : source.url)
  return (response.data?.[list] ?? []).map((item) => ({ label: String(dataGet([].concat(source.option ?? 'name'), item, '', ' - ')), value: item.id }))
}
