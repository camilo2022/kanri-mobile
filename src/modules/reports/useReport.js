import { useEffect, useMemo, useRef, useState } from 'react'
import ReportsService, { isCanceled } from '../../services/reports.service'
import { buildContextFields, buildPayload, dataGet, defaultFields } from './reportUtils'

/**
 * Estado completo de un reporte, igual que la pantalla Show.js de la web (sin la parte visual):
 *  - carga la configuración (find), el origen de la información (contexto) y los campos dinámicos
 *  - carga los catálogos de cada filtro visible; los filtros que dependen de otro (por ejemplo, las órdenes de una
 *    marca) solo piden datos cuando el padre ya tiene valores
 *  - guarda columnas, filtros y origen elegidos, y ejecuta generate / export con el mismo payload que la web
 *
 * @param {string} reportId
 */
// Registros por página en pantalla (el backend usa 50 si no se envía, igual que la web)
const DEFAULT_PER_PAGE = 50

const toChoices = (items) => (Array.isArray(items) ? items.map((item) => ({ label: String(item).toUpperCase(), value: item })) : [])

const useReport = (reportId) => {
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)
  // { report, models, statusses, statussesProcess, destinations } de GET /reports/find
  const [config, setConfig] = useState(null)
  const [context, setContext] = useState(null)
  const [contextSelections, setContextSelections] = useState([])
  const [contextLevel, setContextLevel] = useState(0)
  const [dynamicGroups, setDynamicGroups] = useState({})
  const [catalogs, setCatalogs] = useState({})
  const loadedCatalogs = useRef(new Set())
  const [selectedFields, setSelectedFields] = useState([])
  const [selectedFilters, setSelectedFilters] = useState({})
  const [visibleFilterKeys, setVisibleFilterKeys] = useState([])
  // undefined = todavía no se ha generado; [] = generado sin resultados
  const [data, setData] = useState(undefined)
  const [dataFields, setDataFields] = useState(undefined)
  const [dataLevels, setDataLevels] = useState(undefined)
  const [generating, setGenerating] = useState(false)
  const [exporting, setExporting] = useState(false)
  // { total, per_page, current_page, total_pages } de la última página generada
  const [pagination, setPagination] = useState(null)
  const [perPage, setPerPage] = useState(DEFAULT_PER_PAGE)
  const lastPayload = useRef(null)
  const requestRef = useRef(null)

  // Al salir de la pantalla se cancela la petición en curso (no deja estados ni avisos colgando)
  useEffect(
    () => () => {
      requestRef.current?.abort()
      requestRef.current = null
    },
    [],
  )

  // Configuración del reporte. Al cambiar de reporte se limpia todo, como en la web
  // La pantalla se monta de nuevo por reporte (ver ReportView), así el estado inicial ya está limpio
  useEffect(() => {
    let active = true
    ReportsService.find(reportId)
      .then((body) => {
        if (!active) return
        const info = body.data
        const report = info.report
        const statuses = info.statusses?.[report.settings?.model] ?? info.statusses?.['App\\Models\\TechnicalSheet'] ?? []
        setConfig({
          report,
          models: info.model_type ?? {},
          statusses: toChoices(statuses),
          statussesProcess: toChoices(info.processes_status?.['App\\Models\\Process']),
          destinations: toChoices(info.destinations),
        })
        // Los filtros marcados como visibles por defecto aparecen de entrada
        setVisibleFilterKeys(Object.entries(report.settings?.filters ?? {}).filter(([, item]) => item.show_by_default).map(([key]) => key))
      })
      .catch((error) => active && setLoadError(error))
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [reportId])

  const report = config?.report
  const models = config?.models ?? {}
  const filters = report?.settings?.filters ?? {}
  const hierarchy = useMemo(() => report?.settings?.context?.hierarchy ?? [], [report])

  // Origen de la información (lista de nivel 0 del contexto)
  useEffect(() => {
    if (!report?.settings?.context) return
    let active = true
    const { url, params } = report.settings.context
    ReportsService.fetchUrl(url, params || {})
      .then((body) => active && setContext(body.data || []))
      .catch(() => active && setContext([]))
    return () => {
      active = false
    }
  }, [report])

  // Grupos de columnas que dependen de una consulta (por ejemplo, las secciones de la ficha técnica). Sin url, el
  // grupo queda vacío (availableFields lo arma así mientras tanto). Con todos resueltos se eligen las columnas por defecto
  useEffect(() => {
    if (!report) return
    let active = true
    const groups = report.settings?.fields ?? {}
    const resolving = Object.entries(groups).map(([groupKey, group]) => {
      if (!group.dynamic) return [groupKey, group]
      if (!group.url) return [groupKey, { ...group, fields: {} }]
      return ReportsService.fetchUrl(group.url, group.params || {})
        .then((body) => {
          const items = body.data?.[groupKey] ?? body?.[groupKey] ?? []
          const fields = (Array.isArray(items) ? items : []).reduce((acc, item) => {
            const label = String(item.settings?.code || item.name).toLocaleUpperCase('es-ES')
            acc[item.id] = {
              label,
              value: item.id,
              dynamic_id: item.id,
              data_key: `${item.id}_${label}`,
              display: group.display,
              relations: !!group.relations,
            }
            return acc
          }, {})
          if (active) setDynamicGroups((prev) => ({ ...prev, [groupKey]: { ...group, fields } }))
          return [groupKey, { ...group, fields }]
        })
        .catch(() => [groupKey, { ...group, fields: {} }])
    })
    Promise.all(resolving).then((entries) => {
      if (!active) return
      // Si la persona ya eligió columnas mientras cargaban, se respetan
      setSelectedFields((prev) => (prev.length ? prev : defaultFields(report.settings?.default_fields, Object.fromEntries(entries))))
    })
    return () => {
      active = false
    }
  }, [report])

  // Catálogo de un modelo (o de un padre concreto, para los filtros dependientes). Cada catálogo se pide una vez
  const loadCatalog = async (key, dependencyValues = null) => {
    const values = Array.isArray(dependencyValues) ? dependencyValues : dependencyValues !== null ? [dependencyValues] : [null]
    const [modelKey, modelConfig] = Object.entries(models).find(([, value]) => value.model === key) ?? []
    if (!modelConfig) return
    for (const value of values) {
      const cacheKey = value !== null ? `${key}_${value}` : key
      if (loadedCatalogs.current.has(cacheKey)) continue
      loadedCatalogs.current.add(cacheKey)
      const url = value !== null ? modelConfig.url.replace(/\{[^}]+\}/, String(value)) : modelConfig.url
      try {
        const body = await ReportsService.fetchUrl(url)
        const items = Array.isArray(body.data?.[modelKey]) ? body.data[modelKey] : []
        const aux = items.reduce((acc, item) => {
          acc[item.id] = { id: item.id, ...(!item.person ? { name: item.name, description: item.description } : { person: item.person }) }
          return acc
        }, {})
        setCatalogs((prev) => ({ ...prev, [cacheKey]: { ...(prev[cacheKey] ?? {}), ...aux } }))
      } catch {
        // Si falla, se permite reintentar la próxima vez
        loadedCatalogs.current.delete(cacheKey)
      }
    }
  }

  // Filtro del que depende este (por ejemplo, la orden depende de la marca): { parentKey }
  const getDependencyConfig = (item) => {
    const config = models[item.data]
    if (!config?.param) return null
    const parent = Object.entries(filters).find(([, parentItem]) => models[parentItem.data]?.model === config.param)
    return parent ? { parentKey: parent[0] } : null
  }

  // Carga los catálogos de los filtros visibles (los dependientes solo cuando su padre tiene valores)
  useEffect(() => {
    if (!report) return
    visibleFilterKeys.forEach((key) => {
      const item = filters[key]
      const modelConfig = item && models[item.data]
      if (!modelConfig || modelConfig.param) return
      loadCatalog(modelConfig.model)
    })
  }, [config, visibleFilterKeys]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!report) return
    visibleFilterKeys.forEach((key) => {
      const item = filters[key]
      const modelConfig = item && models[item.data]
      if (!modelConfig?.param) return
      const dependency = getDependencyConfig(item)
      const values = dependency ? selectedFilters[dependency.parentKey] || [] : []
      if (!values.length) return
      loadCatalog(modelConfig.model, values)
    })
  }, [config, visibleFilterKeys, selectedFilters]) // eslint-disable-line react-hooks/exhaustive-deps

  // Opciones de un filtro de lista (el select de la web)
  const catalogOptions = (item) => {
    const modelConfig = models[item.data]
    if (!modelConfig) return []
    const toOptions = (catalog) =>
      Object.values(catalog).map((option) => ({
        value: option.id,
        label: item.data === 'collections' ? `${option.name} - ${option.description ?? ''}` : String(dataGet(modelConfig.option, option, option.name) ?? ''),
      }))
    const dependency = getDependencyConfig(item)
    if (!dependency) return toOptions(catalogs[modelConfig.model] ?? {})
    const values = selectedFilters[dependency.parentKey] || []
    if (!values.length) return []
    const merged = values.reduce((acc, value) => ({ ...acc, ...(catalogs[`${modelConfig.model}_${value}`] ?? {}) }), {})
    return toOptions(merged)
  }

  const filterOptions = (key) => {
    const item = filters[key]
    if (!item) return []
    if (item.data === 'processes') {
      // Estado por proceso: "Corte · Aprobado" (la web los agrupa por proceso)
      return catalogOptions(item).flatMap((process) =>
        (config.statussesProcess ?? []).map((status) => ({
          value: `${process.value}_${status.value}`,
          label: `${process.label} · ${status.label}`,
        })),
      )
    }
    if (key === 'status') return config.statusses ?? []
    if (key === 'destinations') return config.destinations ?? []
    return catalogOptions(item)
  }

  // Filtros que todavía se pueden agregar (la web oculta los que ya están visibles)
  const availableFilterKeys = Object.keys(filters).filter((key) => !visibleFilterKeys.includes(key))

  const addFilter = (key) => setVisibleFilterKeys((prev) => (prev.includes(key) ? prev : [...prev, key]))

  const removeFilter = (key) => {
    if (filters[key]?.show_by_default) return
    setVisibleFilterKeys((prev) => prev.filter((item) => item !== key))
    setSelectedFilters((prev) => {
      const next = { ...prev }
      delete next[key]
      return next
    })
  }

  // Cambiar un padre limpia a sus hijos dependientes (igual que handleFilterChange de la web)
  const changeFilter = (key, values) => {
    const parentModel = models[filters[key]?.data]?.model
    setSelectedFilters((prev) => {
      const next = { ...prev, [key]: values }
      Object.entries(filters).forEach(([childKey, child]) => {
        const childConfig = models[child.data]
        if (childConfig?.param && childConfig.param === parentModel) next[childKey] = []
      })
      return next
    })
  }

  const changeDateRange = (key, type, value) =>
    setSelectedFilters((prev) => ({ ...prev, [key]: { ...prev[key], [type]: value } }))

  // Origen de la información: cada nivel depende del anterior
  const contextOptions = (level) => {
    const item = hierarchy[level]
    if (!item) return []
    if (level === 0) return context?.[item.data] ?? []
    return contextSelections[level - 1]?.[item.data] ?? []
  }

  const selectContext = (level, item) => {
    if (!item) {
      setContextSelections((prev) => prev.slice(0, level))
      setContextLevel(Math.max(level - 1, 0))
      return
    }
    // Al cambiar el origen se quitan las columnas de ese nivel y los resultados
    const labels = hierarchy.slice(0, level + 1).map((entry) => entry.label)
    setSelectedFields((prev) => prev.filter((field) => !labels.includes(field.groupLabel)))
    setData([])
    setDataFields(undefined)
    setDataLevels(undefined)
    setPagination(null)
    lastPayload.current = null
    // Una consulta en curso del origen anterior ya no sirve
    requestRef.current?.abort()
    requestRef.current = null
    setGenerating(false)
    setContextSelections((prev) => {
      const updated = prev.slice(0, level)
      updated[level] = item
      return updated
    })
    setContextLevel(level)
  }

  const contextRequired = !!report?.settings?.context && !contextSelections[contextLevel]

  const contextGroupFields = useMemo(
    () => buildContextFields(report?.settings?.fields?.context, contextSelections[contextLevel], contextLevel, hierarchy),
    [report, contextSelections, contextLevel, hierarchy],
  )

  // Todos los grupos de columnas listos para el modal (dinámicos ya resueltos, y el de contexto)
  const availableFields = useMemo(() => {
    if (!report) return {}
    const groups = {}
    Object.entries(report.settings?.fields ?? {}).forEach(([key, group]) => {
      if (key === 'context') return
      groups[key] = group.dynamic ? dynamicGroups[key] ?? { ...group, fields: {} } : group
    })
    if (contextGroupFields) groups.context = contextGroupFields
    return groups
  }, [report, dynamicGroups, contextGroupFields])

  const payload = () =>
    buildPayload({
      settings: report.settings,
      selectedFields,
      selectedFilters,
      contextSelection: contextSelections[contextLevel] ?? null,
    })

  /**
   * Pide una página del reporte. Solo vale la última petición: un Filtrar nuevo cancela la anterior (AbortController)
   * y una respuesta vieja se descarta. `generating` siempre se apaga al terminar la petición vigente, con o sin error.
   * Devuelve true si llegaron datos; false si la petición se canceló (no hay nada que avisar).
   */
  const request = async (body) => {
    requestRef.current?.abort()
    const controller = new AbortController()
    requestRef.current = controller
    setGenerating(true)
    try {
      const response = await ReportsService.generate(reportId, body, { signal: controller.signal })
      if (requestRef.current !== controller) return false
      const result = response?.data ?? {}
      setData(Array.isArray(result.data) ? result.data : Object.values(result.data ?? {}))
      setDataFields(result.fields ?? [])
      // Nivel de cada fila (1 = total plegable, 2 = detalle de ese total); los reportes planos no lo traen
      setDataLevels(result.levels)
      setPagination(result.pagination ?? null)
      lastPayload.current = body
      return true
    } catch (error) {
      if (isCanceled(error) || requestRef.current !== controller) return false
      throw error
    } finally {
      if (requestRef.current === controller) {
        requestRef.current = null
        setGenerating(false)
      }
    }
  }

  // Ejecutar (página 1, como la web): los errores (422, 403, 500, tiempo agotado) se lanzan para que la pantalla los muestre
  const generate = () => request({ ...payload(), page: 1, per_page: perPage })

  // Cambiar de página o de tamaño repite la última consulta (las columnas y filtros con que se generó)
  const changePage = (page) => (lastPayload.current ? request({ ...lastPayload.current, page }) : Promise.resolve(false))

  const changePerPage = (value) => {
    setPerPage(value)
    return lastPayload.current ? request({ ...lastPayload.current, page: 1, per_page: value }) : Promise.resolve(false)
  }

  // Nombre del Excel como el de la web: reporte (sin "GENERAL") + la colección y la marca elegidas en los filtros
  const exportName = () => {
    const nameFilters = ['App\\Models\\Collection', 'App\\Models\\Trademark']
    return [
      String(report.name).replace(/\s*GENERAL$/i, ''),
      ...nameFilters.flatMap((key) => {
        if (!report.settings?.filters?.[key]) return []
        const selected = selectedFilters[key] || []
        return filterOptions(key)
          .filter((option) => selected.includes(option.value))
          .map((option) => option.label)
      }),
    ].join(' ')
  }

  const exportExcel = async () => {
    setExporting(true)
    try {
      return await ReportsService.exportFile(reportId, payload(), exportName())
    } finally {
      setExporting(false)
    }
  }

  return {
    loading,
    loadError,
    report,
    models,
    filters,
    hierarchy,
    contextSelections,
    contextLevel,
    contextRequired,
    contextOptions,
    selectContext,
    goToContextLevel: setContextLevel,
    availableFields,
    selectedFields,
    setSelectedFields,
    selectedFilters,
    visibleFilterKeys,
    availableFilterKeys,
    addFilter,
    removeFilter,
    changeFilter,
    changeDateRange,
    filterOptions,
    data,
    dataFields,
    dataLevels,
    pagination,
    perPage,
    generating,
    exporting,
    generate,
    changePage,
    changePerPage,
    exportExcel,
  }
}

export default useReport
