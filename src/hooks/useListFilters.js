import { useState } from 'react'

/**
 * Filtros por columna de un listado (FilterPanel + FilterButton de la web). Se envían como `filters[clave][]=valor`:
 * entre claves es «y»; entre los valores de una misma clave, «o». Las opciones de cada campo se piden al abrirlo.
 * Se dibujan con `components/ListFilters` (botón y fichas de lo aplicado) y `components/FilterSheet` (la hoja).
 *
 * @param {Object} list - lo que devuelve useCrudList
 * @param {Array<{ key: string, label: string }>} fields - campos que se pueden filtrar (claves de filterable_columns() del backend)
 * @param {Array<{ key: string, label: string }>} [toggles] - parámetros sí/no que van fuera de `filters` (p. ej. with_stock)
 * @param {Function} fetchOptions - (key) => Promise<Array<{ label, value }>>
 */
const NONE = []

const useListFilters = ({ list, fields = NONE, toggles = NONE, fetchOptions }) => {
  const { params, filterErrors } = list
  const [visible, setVisible] = useState(false)
  const [options, setOptions] = useState({})

  // Si el backend rechaza un filtro, la hoja se abre con el error en su campo (igual que la web)
  const [seenErrors, setSeenErrors] = useState(filterErrors)
  if (seenErrors !== filterErrors) {
    setSeenErrors(filterErrors)
    if (Object.keys(filterErrors).length > 0) setVisible(true)
  }

  const applied = {
    ...Object.fromEntries(toggles.filter((toggle) => params[toggle.key]).map((toggle) => [toggle.key, true])),
    ...params.filters,
  }

  // Un campo sin opciones (falló la carga) se vuelve a pedir al abrirlo otra vez
  const loadOptions = async (key) => {
    if (options[key]?.length) return
    setOptions((prev) => ({ ...prev, [key]: undefined }))
    let loaded = []
    try {
      loaded = await fetchOptions(key)
    } catch {
      loaded = []
    }
    setOptions((prev) => ({ ...prev, [key]: loaded }))
  }

  const apply = (values) => {
    const filters = Object.fromEntries(Object.entries(values).filter(([key]) => !toggles.some((toggle) => toggle.key === key)))
    setVisible(false)
    list.setFilter({ filters, ...Object.fromEntries(toggles.map((toggle) => [toggle.key, !!values[toggle.key]])) })
  }

  return { visible, open: () => setVisible(true), close: () => setVisible(false), fields, toggles, options, loadOptions, applied, apply, errors: filterErrors }
}

/** Opciones de un campo a partir de un catálogo completo (la lista sin paginar, como la pide la web). */
export const catalogOptions = async (service, listKey, label = (item) => item.name) => {
  const response = await service.all()
  return (response.data?.[listKey] ?? []).map((item) => ({ label: String(label(item) ?? ''), value: item.id }))
}

/** Opciones fijas: el texto es el mismo valor que recibe el backend. */
export const fixedOptions = (values) => values.map((value) => ({ label: value, value }))

export default useListFilters
