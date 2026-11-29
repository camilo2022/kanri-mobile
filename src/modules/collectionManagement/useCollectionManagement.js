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
 *   extras     marcas, categorías y subcategorías asociadas a mano que todavía no tienen fichas guardadas
 *              (solo viven en memoria, igual que en la web)
 *   drafts     fichas modificadas o nuevas aún sin guardar, por id (el `technicalSheetsModified` de Redux en la web):
 *              se editan una por una y se guardan juntas con "Guardar cambios", o cada una desde su editor
 *   errors     errores del backend del último guardado fallido, por id de ficha
 *   skeleton   árbol de la colección que manda el backend (marcas → categorías → subcategorías con su conteo), sin fichas
 *   loadedBrands / loadingBrands  marcas cuyas fichas ya se trajeron / se están trayendo (como la web: las fichas de
 *              una marca se piden solo al elegirla, find?trademark_id=, y quedan en caché)
 */
const INITIAL = {
  catalogs: null,
  catalogError: null,
  loadingCatalogs: false,
  collection: null,
  loadingCollection: false,
  sheets: {},
  extras: { brands: {}, categories: {}, subcategories: {} },
  drafts: {},
  errors: {},
  skeleton: {},
  loadedBrands: {},
  loadingBrands: {},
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

/**
 * Abre una colección: UNA petición con el árbol de marcas (sin fichas). Las fichas de cada marca se piden al elegirla
 * (loadBrand). Antes se pedían todas las marcas al abrir (1 + 14 peticiones, ~16 s en C62026). Lanza el error del
 * backend si falla.
 */
const loadCollection = async (id) => {
  setState({ loadingCollection: true, loadProgress: null })
  try {
    const response = await CollectionManagementService.find(id, {})
    const collection = response.data.collection
    const sheets = {}
    for (const raw of collection.technical_sheets ?? []) {
      sheets[raw.id] = normalizeSheet(raw)
    }
    // Las fichas van aparte (por id); la colección queda liviana
    const rest = { ...collection }
    delete rest.technical_sheets
    delete rest.tree
    setState({
      collection: rest,
      sheets,
      skeleton: collection.tree ?? {},
      loadedBrands: {},
      loadingBrands: {},
      extras: INITIAL.extras,
      drafts: {},
      errors: {},
      loadingCollection: false,
      loadProgress: null,
    })
    return rest
  } catch (error) {
    setState({ loadingCollection: false, loadProgress: null })
    throw error
  }
}

const clearCollection = () => setState({ collection: null, sheets: {}, skeleton: {}, loadedBrands: {}, loadingBrands: {}, extras: INITIAL.extras, drafts: {}, errors: {} })

/** Trae (una sola vez) las fichas de una marca de la colección abierta y las suma a las demás. */
const loadBrand = async (collectionId, brandId) => {
  const key = String(brandId)
  if (state.loadedBrands[key] || state.loadingBrands[key]) return
  setState((prev) => ({ loadingBrands: { ...prev.loadingBrands, [key]: true } }))
  try {
    const response = await CollectionManagementService.find(collectionId, { trademark_id: brandId })
    if (String(state.collection?.id) !== String(collectionId)) return
    const fresh = {}
    for (const raw of response?.data?.collection?.technical_sheets ?? []) fresh[raw.id] = normalizeSheet(raw)
    setState((prev) => ({
      sheets: { ...prev.sheets, ...fresh },
      loadedBrands: { ...prev.loadedBrands, [key]: true },
      loadingBrands: without(prev.loadingBrands, key),
    }))
  } catch (error) {
    setState((prev) => ({ loadingBrands: without(prev.loadingBrands, key) }))
    throw error
  }
}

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

/**
 * Marca → categoría → subcategoría → fichas, armado con las fichas, el árbol del backend (`skeleton`: así se ven todas
 * las marcas aunque sus fichas aún no se hayan pedido; cada subcategoría trae `count`) y lo que se asoció a mano.
 */
export const buildTree = (sheets, extras, skeleton = {}) => {
  const brands = {}
  const brand = (trademark) => (brands[trademark.id] ??= { id: trademark.id, name: trademark.name, categories: {} })
  const category = (b, cat) => (b.categories[cat.id] ??= { id: cat.id, name: cat.name, subcategories: {} })
  const subcategory = (c, sub) => (c.subcategories[sub.id] ??= { id: sub.id, name: sub.name, sheets: [] })

  // Primero lo que ya existe por las fichas y después lo asociado a mano: así una categoría o subcategoría asociada a una
  // marca (o categoría) que solo existe por sus fichas encuentra su padre y se ve
  Object.values(sheets).forEach((sheet) => {
    const trademark = sheet.product?.trademark
    const sub = sheet.product?.subcategory
    const cat = sub?.category?.[0]
    if (!trademark || !sub || !cat) return
    subcategory(category(brand(trademark), cat), sub).sheets.push(sheet)
  })
  Object.values(skeleton ?? {}).forEach((trademark) => {
    if (!trademark?.id) return
    const b = brand(trademark)
    Object.values(trademark.categories ?? {}).forEach((cat) => {
      const c = category(b, cat)
      Object.values(cat.subcategories ?? {}).forEach((sub) => {
        subcategory(c, sub).count = Number(sub.technical_sheets_count) || 0
      })
    })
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
  return Object.values(brands)
    .sort(byName)
    .map((b) => ({
      ...b,
      categories: Object.values(b.categories)
        .sort(byName)
        .map((c) => ({ ...c, subcategories: Object.values(c.subcategories).sort(byName) })),
    }))
}

/**
 * Trae en segundo plano (de a 2) las fichas de las marcas que faltan, para que el avance de la colección y los estados
 * sean de la colección completa sin bloquear la pantalla (la marca elegida ya se ve).
 */
let backgroundFor = null
const loadAllBrands = async (collectionId) => {
  if (backgroundFor === String(collectionId)) return
  backgroundFor = String(collectionId)
  const pending = Object.values(state.skeleton ?? {})
    .map((brand) => brand?.id)
    .filter((brandId) => brandId !== undefined && brandId !== null && !state.loadedBrands[String(brandId)])
  let next = 0
  const worker = async () => {
    while (next < pending.length && String(state.collection?.id) === String(collectionId)) {
      const brandId = pending[next++]
      try {
        await loadBrand(collectionId, brandId)
      } catch {
        // Si una marca falla aquí se reintenta al elegirla
      }
    }
  }
  await Promise.all([worker(), worker()])
  if (backgroundFor === String(collectionId)) backgroundFor = null
}

const actions = {
  loadCatalogs,
  loadAllBrands,
  loadCollection,
  loadBrand,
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
  const tree = useMemo(() => buildTree(merged, current.extras, current.skeleton), [merged, current.extras, current.skeleton])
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
