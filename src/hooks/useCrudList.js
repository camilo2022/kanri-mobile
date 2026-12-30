import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useToast } from '../context/ToastContext'

/**
 * Estado de un listado paginado del servidor, como el de las páginas List.js de la web:
 * { search, per_page, page, column, dir, with_trashed } y la respuesta { data.<listKey>, data.meta.pagination }.
 *
 * @param {Function} fetcher - (params) => Promise con la respuesta de /all
 * @param {string} listKey - clave de la lista dentro de `data`
 * @param {Object} [extraParams] - filtros adicionales (se envían en cada petición)
 * @param {Object} [initial] - cambios al estado inicial (por ejemplo { column: 'created_at', dir: 'desc' })
 */
const INITIAL = { search: '', per_page: 10, page: 1, column: 'id', dir: 'asc', with_trashed: true }

const useCrudList = (fetcher, listKey, extraParams, initial) => {
  const toast = useToast()
  const [params, setParams] = useState({ ...INITIAL, ...initial })
  const [rows, setRows] = useState([])
  const [pagination, setPagination] = useState({ total: 0, current_page: 1, total_pages: 1, per_page: 10 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  // Errores del 422 en los filtros por columna (`filters.color`…): los muestra la hoja de filtros (useListFilters)
  const [filterErrors, setFilterErrors] = useState({})
  const hasRows = useRef(false)
  const [refreshing, setRefreshing] = useState(false)
  const request = useRef(0)
  const paramsRef = useRef(null)
  const fetcherRef = useRef(fetcher)
  useEffect(() => {
    fetcherRef.current = fetcher
  })
  // Los filtros llegan como objeto nuevo en cada render; se comparan por su contenido
  const extraKey = JSON.stringify(extraParams ?? {})
  const extra = useMemo(() => JSON.parse(extraKey), [extraKey])

  const load = useCallback(
    async (current) => {
      const id = ++request.current
      try {
        const response = await fetcherRef.current({ ...current, ...extra })
        if (id !== request.current) return
        const list = response.data?.[listKey] ?? []
        hasRows.current = list.length > 0
        setRows(list)
        setError(null)
        setFilterErrors({})
        setPagination(response.data?.meta?.pagination ?? { total: 0, current_page: 1, total_pages: 1, per_page: 10 })
      } catch (error) {
        if (id !== request.current) return
        // Un 422 del buscador (p. ej. "No se permiten etiquetas HTML ni scripts.") trae el motivo en errors.search
        const rejected = Object.entries(error?.errors ?? {}).filter(([key]) => key.startsWith('filters'))
        const message = [].concat(error?.errors?.search ?? rejected[0]?.[1] ?? [])[0] ?? error?.error?.message ?? error?.message ?? 'No se pudieron cargar los datos'
        // Sin datos que mostrar, el error ocupa la pantalla (con la mascota); si ya había lista, solo se avisa
        setError(message)
        setFilterErrors(Object.fromEntries(rejected))
        if (hasRows.current && rejected.length === 0) toast.error(message)
      } finally {
        if (id === request.current) {
          setLoading(false)
          setRefreshing(false)
        }
      }
    },
    [listKey, extra, toast],
  )

  useEffect(() => {
    paramsRef.current = params
    load(params)
  }, [params, load])

  const reload = useCallback(() => load(paramsRef.current), [load])

  const update = (patch) => {
    setLoading(true)
    setParams((value) => ({ ...value, ...patch }))
  }

  return {
    params,
    rows,
    pagination,
    loading,
    refreshing,
    error,
    filterErrors,
    setSearch: (search) => update({ search, page: 1 }),
    setPage: (page) => update({ page }),
    setPerPage: (per_page) => update({ per_page, page: 1 }),
    // Mientras la lista carga no se cambia el orden (como el bloqueo de orden de la web): evita pedir dos órdenes seguidos
    setSort: (column, dir) => {
      if (loading) return
      update({ column, dir, page: 1 })
    },
    setTrashed: (with_trashed) => update({ with_trashed, page: 1 }),
    setFilter: (patch) => update({ ...patch, page: 1 }),
    // Estable y siempre con los filtros actuales: sirve desde un useFocusEffect que se creó antes de buscar u ordenar
    reload,
    refresh: () => {
      setRefreshing(true)
      load(params)
    },
  }
}

export default useCrudList
