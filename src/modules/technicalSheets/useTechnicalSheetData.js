import { useCallback, useEffect, useRef, useState } from 'react'
import ProductsService from '../../services/products.service'
import { processesService } from '../../services/processes.service'
import TechnicalSheetsService, { fetchHeaderCatalog, HEADER_CATALOGS } from '../../services/technicalSheets.service'
import { dependentCatalog, DEFAULT_STATUS } from './sheetModel'

/**
 * Carga todo lo que necesita una pantalla de ficha técnica: el producto, su ficha (si existe), los procesos con sus
 * subprocesos y operaciones, las tipologías, los catálogos del encabezado y los catálogos dinámicos (los
 * selectdinamic de las tablas, que la web pide según la estructura).
 *
 * Las respuestas del backend vienen en `data` (igual que el resto de servicios de la app).
 */

const byId = (list) =>
  (Array.isArray(list) ? list : []).reduce((acc, item) => {
    acc[item.id] = item
    return acc
  }, {})

const toError = (error) => error?.error?.message ?? error?.message ?? 'No se pudo cargar la ficha técnica.'

/**
 * Carga todo lo de una ficha técnica sin pasar por React (la usa el hook y el cambio de estado desde el listado).
 * Devuelve el estado ya armado: producto, ficha, modelos, estados, procesos, tipologías y catálogos del encabezado.
 */
export async function fetchSheetData(productId) {
  const [productBody, sheetBody, processesBody, typologies, ...catalogs] = await Promise.all([
    ProductsService.find(productId),
    TechnicalSheetsService.find(productId),
    // with_trashed_children: trae también los subprocesos y operaciones desactivados que la ficha ya tenga marcados (solo para verlos)
    processesService.all({ in_technical_sheet: true, with_trashed_children: true }),
    fetchHeaderCatalog('typologies'),
    ...Object.keys(HEADER_CATALOGS)
      .filter((name) => name !== 'typologies')
      .map((name) => fetchHeaderCatalog(name)),
  ])

  const catalogNames = Object.keys(HEADER_CATALOGS).filter((name) => name !== 'typologies')
  const catalogMap = catalogNames.reduce((acc, name, index) => {
    acc[name] = catalogs[index]
    return acc
  }, {})

  const product = productBody?.data?.product ?? null
  const sheetData = sheetBody?.data ?? null
  // Los modelos (rutas de catálogos) vienen del producto; la ficha, si trae los suyos, los reemplaza (como la web)
  const models = sheetData?.model_types ?? productBody?.data?.model_types ?? {}
  const statusesSource = sheetData ?? productBody?.data ?? {}

  return {
    loading: false,
    error: null,
    product,
    sheet: sheetData?.technical_sheet ?? null,
    models,
    sheetStatuses: Array.isArray(statusesSource.status_technical_sheet) ? statusesSource.status_technical_sheet : [],
    detailStatuses: Array.isArray(statusesSource.status_technical_sheet_detail) ? statusesSource.status_technical_sheet_detail : [DEFAULT_STATUS],
    processes: Array.isArray(processesBody?.data?.processes) ? processesBody.data.processes : [],
    typologies: (Array.isArray(typologies) ? typologies : []).map((item) => ({ ...item })),
    catalogs: catalogMap,
    catalogsData: {},
  }
}

export default function useTechnicalSheetData(productId) {
  const [state, setState] = useState({
    loading: true,
    error: null,
    product: null,
    sheet: null,
    models: {},
    sheetStatuses: [],
    detailStatuses: [],
    processes: [],
    typologies: [],
    catalogs: {},
    catalogsData: {},
  })
  const requested = useRef(new Set())
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const load = useCallback(async () => {
    setState((prev) => ({ ...prev, loading: true, error: null }))
    try {
      const loaded = await fetchSheetData(productId)
      if (!mounted.current) return
      setState(loaded)
      requested.current = new Set()
    } catch (error) {
      if (mounted.current) setState((prev) => ({ ...prev, loading: false, error: toError(error) }))
    }
  }, [productId])

  useEffect(() => {
    load()
  }, [load])

  /**
   * Pide el catálogo de un selectdinamic a la url de `models`. Con `param` (catálogo dependiente) guarda la lista
   * bajo `<modelo>_<valorPadre>`, como hace la web. Cada catálogo se pide una sola vez.
   */
  const requestCatalog = useCallback(
    async (model, param = null, value = null) => {
      const cacheKey = param && value ? `${model}_${value}` : model
      if (requested.current.has(cacheKey)) return
      requested.current.add(cacheKey)
      const entry = Object.entries(state.models).find(([, meta]) => meta.model === model)
      if (!entry) return
      const [key, meta] = entry
      let url = meta.url
      if (param && value && url.includes(`{${param}}`)) url = url.replace(`{${param}}`, value)
      try {
        // Al editar una ficha existente, el catálogo trae también los desactivados (para mostrar lo que ya está guardado)
        const body = await TechnicalSheetsService.catalog(url, state.sheet ? { with_trashed: 1 } : undefined)
        if (!mounted.current) return
        const list = Array.isArray(body?.data?.[key]) ? body.data[key] : []
        setState((prev) => ({ ...prev, catalogsData: { ...prev.catalogsData, [cacheKey]: byId(list) } }))
      } catch {
        requested.current.delete(cacheKey)
      }
    },
    [state.models, state.sheet],
  )

  /** Catálogo dependiente que falta para una fila (selectdinamic con param) */
  const ensureDependent = useCallback(
    (field, row) => {
      const dependency = dependentCatalog(field, row, state.models)
      if (dependency && !state.catalogsData[`${dependency.model}_${dependency.value}`]) {
        requestCatalog(dependency.model, dependency.modelParam, dependency.value)
      }
    },
    [state.models, state.catalogsData, requestCatalog],
  )

  return { ...state, reload: load, requestCatalog, ensureDependent, setState }
}
