import { useCallback, useEffect, useRef, useState } from 'react'
import { useFocusEffect } from 'expo-router'

/**
 * FeatureCollection de un mapa según sus filtros. Los filtros vacíos no se envían y una respuesta vieja no reemplaza a la
 * nueva. Mientras llega la nueva se conserva la anterior; si falla, se quita: no se dejan puntos de otro filtro a la vista.
 *
 * @param {Function} load - (params) => Promise<{ data: FeatureCollection }>
 * @param {Object|null} filters - null: todavía no se puede consultar (falta un dato obligatorio)
 * @returns {{ collection, loading, error, key, reload }} `key` identifica los filtros de lo que se está mostrando
 */
const useGeoJson = (load, filters) => {
  const wanted = filters ? JSON.stringify(Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== null && value !== undefined && value !== ''))) : null
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState({ key: null, attempt: 0, collection: null, error: null })

  useEffect(() => {
    if (wanted === null) return undefined
    let active = true
    load(JSON.parse(wanted))
      .then((response) => active && setState({ key: wanted, attempt, collection: response.data, error: null }))
      .catch((error) => active && setState({ key: wanted, attempt, collection: null, error }))
    return () => {
      active = false
    }
  }, [load, wanted, attempt])

  const reload = useCallback(() => setAttempt((current) => current + 1), [])

  // Al volver de otra pantalla (la ficha de una visita, editar una sucursal) se refresca
  const first = useRef(true)
  useFocusEffect(
    useCallback(() => {
      if (first.current) first.current = false
      else reload()
    }, [reload]),
  )

  if (wanted === null) return { collection: null, loading: false, error: null, key: null, reload }
  return { ...state, loading: state.key !== wanted || state.attempt !== attempt, reload }
}

export default useGeoJson
