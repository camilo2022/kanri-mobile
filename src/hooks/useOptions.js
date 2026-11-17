import { useEffect, useState } from 'react'
import api from '../api/api'
import { useGateTask } from '../components/FormGate'

/**
 * Opciones de un select cargadas de la API (los catálogos que la web pide con react-select).
 *
 * @param {Object|null} source - { url, params, listKey, label, value = 'id', flatten, filter }
 *   url      ruta que devuelve la lista completa (sin per_page, la API devuelve todo)
 *   listKey  clave de la lista en `data`
 *   label    (item) => texto, o nombre de un campo
 *   flatten  si cada item trae una lista (por ejemplo `permissions` de cada rol), usa esos elementos
 * @returns {{ options: Array<{label: string, value: any}>, loading: boolean }}
 */
const useOptions = (source) => {
  // `url` marca de qué ruta son las opciones guardadas: mientras no coincida con la pedida, sigue "cargando"
  // (así un select cuya ruta aparece después, o cambia, no se ve vacío antes de tiempo)
  const [state, setState] = useState({ url: null, options: [] })

  useEffect(() => {
    if (!source) return
    const url = source.url
    let active = true
    api
      .get(source.url, { params: source.params })
      .then((response) => {
        if (!active) return
        let items = response.data?.data?.[source.listKey] ?? []
        if (source.flatten) items = items.flatMap((item) => item[source.flatten] ?? [])
        if (source.filter) items = items.filter(source.filter)
        const label = typeof source.label === 'function' ? source.label : (item) => item[source.label ?? 'name']
        setState({ url, options: items.map((item) => ({ label: String(label(item)), value: item[source.value ?? 'id'], item })) })
      })
      .catch(() => active && setState({ url, options: [] }))
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source?.url])

  const loading = !!source && state.url !== source.url
  useGateTask(loading)
  return { options: state.url === source?.url ? state.options : [], loading }
}

export default useOptions
