import { useCallback, useMemo, useSyncExternalStore } from 'react'
import CollectionManagementService from '../../services/collectionManagement.service'
import { normalizeSheet } from './sheetModel'

/**
 * Estado compartido de Gestión de Colecciones (lo que en la web vive en ManagementCollection.js +
 * CollectionManagement.js + Redux). Es un almacén fuera de React para que las tres pantallas (elegir colección,
 * colección activa y editor de ficha) vean lo mismo sin tocar los layouts compartidos.
 *
 *   catalogs   procesos, insumos, tipos de prenda, tonos, botas, marcas, categorías y tipologías
 *   collection la colección abierta, con `sheets` (fichas por id, normalizadas)
 *   serverTree el árbol marca → categoría → subcategoría que manda el backend (con `technical_sheets_count`); las fichas
 *              completas no vienen con la colección: se piden por marca y categoría (`loadSheets`, como la web)
 *   loadedScopes categorías (`marca:categoría`) cuyas fichas ya se pidieron
 *   extras     marcas, categorías y subcategorías asociadas a mano que todavía no tienen fichas guardadas
 *              (solo viven en memoria, igual que en la web)
 *   drafts     fichas modificadas o nuevas aún sin guardar, por id (el `technicalSheetsModified` de Redux en la web):
 *              se editan una por una y se guardan juntas con "Guardar cambios", o cada una desde su editor
 *   errors     errores del backend del último guardado fallido, por id de ficha
 */
const INITIAL = {
  catalogs: null,
  catalogError: null,
  loadingCatalogs: false,
  collection: null,
  loadingCollection: false,
  serverTree: {},
  loadedScopes: {},
  loadingSheets: false,
  sheets: {},
  extras: { brands: {}, categories: {}, subcategories: {} },
  drafts: {},
  errors: {},
}

let state = INITIAL
const listeners = new Set()

const setState = (patch) => {
  state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) }
  listeners.forEach((listener) => listener())
}

const subscribe = (listener) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

const list = (response, key) => (Array.isArray(response?.data?.[key]) ? response.data[key] : [])
const codeLabel = (item) => `${item.settings?.code ?? 'N/A'} - ${item.name ?? 'N/A'}`
const toOptions = (items) => items.map((item) => ({ label: codeLabel(item), value: item.id, data: item }))

// Pide los catálogos en paralelo; si alguno falla, el resto igual se usa y se informa el error
const requestCatalogs = async () => {
  const service = CollectionManagementService
  const keys = ['processes', 'supplyTypes', 'garmentTypes', 'washTones', 'bootTypes', 'trademarks', 'categories', 'typologies']
  const results = await Promise.allSettled(keys.map((key) => service[key]()))
  const failed = results.find((result) => result.status === 'rejected')
  const error = failed ? (failed.reason?.error?.message ?? failed.reason?.message ?? 'No se pudo cargar la información.') : null
  const value = (index) => (results[index].status === 'fulfilled' ? results[index].value : null)
  const supplyTypes = list(value(1), 'supply_types')
  const supplies = {}
  for (const type of supplyTypes) {
    supplies[type.id] = (type.supplies ?? []).map((supply) => ({
      label: `${supply.name ?? 'N/A'} - ${supply.description ?? 'N/A'}`,
      value: supply.id,
      data: supply,
    }))
  }
  const catalogs = {
    processes: list(value(0), 'processes'),
    supplyTypes,
    supplies,
    garmentTypes: toOptions(list(value(2), 'garment_types')),
    washTones: toOptions(list(value(3), 'wash_tones')),
    bootTypes: toOptions(list(value(4), 'boot_types')),
    trademarks: list(value(5), 'trademarks'),
    categories: list(value(6), 'categories'),
    typologies: list(value(7), 'typologies').map((item) => ({
      label: item.name,
      value: item.id,
      processes: (item.processes ?? []).map((process) => process.id),
    })),
  }
  return { catalogs, error }
}

let catalogsPromise = null

/** Carga los catálogos una sola vez (o de nuevo con `force`, el "Sincronizar información" de la web). */
const loadCatalogs = (force = false) => {
  if (catalogsPromise && !force) return catalogsPromise
  setState({ loadingCatalogs: true, catalogError: null })
  catalogsPromise = requestCatalogs()
    .then(({ catalogs, error }) => {
      setState({ catalogs, catalogError: error, loadingCatalogs: false })
      return catalogs
    })
    .catch((error) => {
      setState({ catalogError: error?.message ?? 'No se pudo cargar la información.', loadingCatalogs: false })
      return null
    })
  return catalogsPromise
}

/** Abre una colección con su árbol de marcas, categorías y subcategorías (sin fichas); lanza el error del backend si falla. */
const loadCollection = async (id) => {
  setState({ loadingCollection: true })
  try {
    const response = await CollectionManagementService.find(id)
    const collection = response.data.collection
    const rest = { ...collection }
    delete rest.technical_sheets
    delete rest.tree
    setState({
      collection: rest,
      serverTree: collection.tree ?? {},
      loadedScopes: {},
      sheets: {},
      extras: INITIAL.extras,
      drafts: {},
      errors: {},
      loadingCollection: false,
    })
    return rest
  } catch (error) {
    setState({ loadingCollection: false })
    throw error
  }
}

const sheetScope = (sheet) => `${sheet.product?.trademark?.id}:${sheet.product?.subcategory?.category?.[0]?.id}`

/**
 * Pide las fichas de una categoría de una marca (GET find con trademark_id y category_id, como la web) y las suma a las
 * ya cargadas. Si esa categoría ya se pidió no vuelve a pedirla, salvo con `force`. Los borradores no se tocan.
 */
const loadSheets = async (collectionId, brandId, categoryId, force = false) => {
  const scope = `${brandId}:${categoryId}`
  if (!force && state.loadedScopes[scope]) return
  setState({ loadingSheets: true })
  try {
    const response = await CollectionManagementService.find(collectionId, { trademark_id: brandId, category_id: categoryId })
    const fetched = {}
    for (const raw of response.data.collection.technical_sheets ?? []) {
      fetched[raw.id] = normalizeSheet(raw)
    }
    setState((prev) => {
      const kept = Object.fromEntries(Object.entries(prev.sheets).filter(([, sheet]) => sheetScope(sheet) !== scope))
      return { sheets: { ...kept, ...fetched }, loadedScopes: { ...prev.loadedScopes, [scope]: true }, loadingSheets: false }
    })
  } catch (error) {
    setState({ loadingSheets: false })
    throw error
  }
}

const clearCollection = () => setState({ collection: null, serverTree: {}, loadedScopes: {}, sheets: {}, extras: INITIAL.extras, drafts: {}, errors: {} })

const without = (map, id) => {
  const next = { ...map }
  delete next[id]
  return next
}

/**
 * Guarda en memoria la ficha que devolvió el backend (nueva o actualizada). `replacedId` es el id con el que se
 * editaba (el temporal "temp-..." de una ficha nueva): su borrador y sus errores se quitan.
 */
const upsertSheet = (raw, replacedId) => {
  const fresh = normalizeSheet(raw)
  setState((prev) => {
    const drafts = without(without(prev.drafts, fresh.id), replacedId ?? fresh.id)
    const errors = without(without(prev.errors, fresh.id), replacedId ?? fresh.id)
    return { sheets: { ...prev.sheets, [fresh.id]: fresh }, drafts, errors }
  })
  return fresh
}

/** Deja una ficha modificada (o nueva) pendiente por guardar. */
const setDraft = (id, sheet) => setState((prev) => ({ drafts: { ...prev.drafts, [id]: sheet } }))

/** Descarta los cambios sin guardar de una ficha (o elimina la fila nueva, como el botón "Eliminar" de la web). */
const discardDraft = (id) => setState((prev) => ({ drafts: without(prev.drafts, id), errors: without(prev.errors, id) }))

const setSheetError = (id, error) => setState((prev) => ({ errors: error ? { ...prev.errors, [id]: error } : without(prev.errors, id) }))

/**
 * "Guardar Cambios" de la web: envía una por una las fichas pendientes. Las que guardan salen de los borradores;
 * las que fallan quedan con su error. Devuelve { saved, total }.
 */
const saveDrafts = async (buildPayload) => {
  const pending = Object.entries(state.drafts)
  let saved = 0
  for (const [id, sheet] of pending) {
    const result = await CollectionManagementService.save(buildPayload(sheet))
    if (result.success && result.data?.technical_sheet) {
      upsertSheet(result.data.technical_sheet, id)
      saved += 1
    } else {
      setSheetError(id, result.error ?? {})
    }
  }
  return { saved, total: pending.length }
}

const addBrand = (trademark) =>
  setState((prev) => ({
    extras: { ...prev.extras, brands: { ...prev.extras.brands, [trademark.id]: { id: trademark.id, name: trademark.name } } },
  }))

const addCategory = (brandId, category) =>
  setState((prev) => ({
    extras: {
      ...prev.extras,
      categories: {
        ...prev.extras.categories,
        [brandId]: { ...prev.extras.categories[brandId], [category.id]: { id: category.id, name: category.name } },
      },
    },
  }))

const addSubcategory = (brandId, categoryId, subcategory) => {
  const key = `${brandId}:${categoryId}`
  setState((prev) => ({
    extras: {
      ...prev.extras,
      subcategories: {
        ...prev.extras.subcategories,
        [key]: { ...prev.extras.subcategories[key], [subcategory.id]: { id: subcategory.id, name: subcategory.name } },
      },
    },
  }))
}

/** Marca → categoría → subcategoría → fichas, armado con las fichas más lo que se asoció a mano. */
export const buildTree = (sheets, extras, serverTree = {}, loadedScopes = {}) => {
  const brands = {}
  const brand = (trademark) => (brands[trademark.id] ??= { id: trademark.id, name: trademark.name, categories: {} })
  const category = (b, cat) => (b.categories[cat.id] ??= { id: cat.id, name: cat.name, subcategories: {} })
  const subcategory = (c, sub) => (c.subcategories[sub.id] ??= { id: sub.id, name: sub.name, sheets: [], serverCount: 0 })

  // Base: lo que manda el backend (con el número de fichas de cada subcategoría, aunque no se hayan cargado)
  Object.values(serverTree).forEach((trademark) => {
    const b = brand(trademark)
    Object.values(trademark.categories ?? {}).forEach((cat) => {
      const c = category(b, cat)
      Object.values(cat.subcategories ?? {}).forEach((sub) => {
        subcategory(c, sub).serverCount = sub.technical_sheets_count ?? 0
      })
    })
  })

  // Primero lo que ya existe por las fichas y después lo asociado a mano: así una categoría o subcategoría asociada a una
  // marca (o categoría) que solo existe por sus fichas encuentra su padre y se ve
  Object.values(sheets).forEach((sheet) => {
    const trademark = sheet.product?.trademark
    const sub = sheet.product?.subcategory
    const cat = sub?.category?.[0]
    if (!trademark || !sub || !cat) return
    subcategory(category(brand(trademark), cat), sub).sheets.push(sheet)
  })
  Object.values(extras.brands).forEach((trademark) => brand(trademark))
  Object.entries(extras.categories).forEach(([brandId, items]) => {
    if (brands[brandId]) Object.values(items).forEach((cat) => category(brands[brandId], cat))
  })
  Object.entries(extras.subcategories).forEach(([key, items]) => {
    const [brandId, categoryId] = key.split(':')
    const parent = brands[brandId]?.categories[categoryId]
    if (parent) Object.values(items).forEach((sub) => subcategory(parent, sub))
  })
  const byName = (a, b) => String(a.name).localeCompare(String(b.name))
  // Cantidad que se muestra: las fichas reales si la categoría ya se cargó; si no, la del backend
  const withTotal = (b, c, sub) => ({ ...sub, total: loadedScopes[`${b.id}:${c.id}`] ? sub.sheets.length : Math.max(sub.sheets.length, sub.serverCount) })
  return Object.values(brands)
    .sort(byName)
    .map((b) => ({
      ...b,
      categories: Object.values(b.categories)
        .sort(byName)
        .map((c) => ({ ...c, subcategories: Object.values(c.subcategories).sort(byName).map((sub) => withTotal(b, c, sub)) })),
    }))
}

const actions = {
  loadCatalogs,
  loadCollection,
  loadSheets,
  clearCollection,
  upsertSheet,
  setDraft,
  discardDraft,
  setSheetError,
  saveDrafts,
  addBrand,
  addCategory,
  addSubcategory,
}

/** Estado y acciones de Gestión de Colecciones; cualquier pantalla que lo use se vuelve a pintar al cambiar. */
const useCollectionManagement = () => {
  const current = useSyncExternalStore(subscribe, () => state, () => state)
  // Lo que se ve: las fichas guardadas con los borradores encima (y las filas nuevas)
  const merged = useMemo(() => ({ ...current.sheets, ...current.drafts }), [current.sheets, current.drafts])
  const tree = useMemo(() => buildTree(merged, current.extras, current.serverTree, current.loadedScopes), [merged, current.extras, current.serverTree, current.loadedScopes])
  const hasExtras = useMemo(
    () =>
      Object.keys(current.extras.brands).length > 0 ||
      Object.keys(current.extras.categories).length > 0 ||
      Object.keys(current.extras.subcategories).length > 0,
    [current.extras],
  )
  const getSheet = useCallback((id) => current.sheets[id] ?? null, [current.sheets])
  const getDraft = useCallback((id) => current.drafts[id] ?? null, [current.drafts])
  const draftCount = Object.keys(current.drafts).length
  return { ...current, ...actions, merged, tree, hasExtras, getSheet, getDraft, draftCount }
}

export default useCollectionManagement
