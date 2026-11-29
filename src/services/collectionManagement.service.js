import api, { toApiError } from '../api/api'

/**
 * Servicios de Gestión de Colecciones (ver kanri-frontend/src/services/collection_management.service.js y los
 * servicios de los catálogos que carga ManagementCollection.js). Rutas verificadas en kanri-backend/routes/api.php.
 */
const get = async (url, params) => {
  try {
    const response = await api.get(url, { params })
    return response.data
  } catch (error) {
    throw toApiError(error)
  }
}

// Mismo aplanado que `appendFormData` de la web: objetos y listas con corchetes; null/undefined se omiten
const appendFormData = (formData, data, parentKey = '') => {
  if (data === null || data === undefined) return
  // Archivo de React Native: { uri, name, type }
  if (typeof data === 'object' && data.uri && data.name && data.type) {
    formData.append(parentKey, data)
    return
  }
  if (Array.isArray(data)) {
    data.forEach((value, index) => appendFormData(formData, value, `${parentKey}[${index}]`))
    return
  }
  if (typeof data === 'object') {
    Object.entries(data).forEach(([key, value]) =>
      appendFormData(formData, value, parentKey ? `${parentKey}[${key}]` : key),
    )
    return
  }
  formData.append(parentKey, String(data))
}

/**
 * El backend de Gestión (colecciones y producción) ya no devuelve todas las fichas en `find`: sin filtros responde la
 * colección con `tree` (marcas → categorías → subcategorías con `technical_sheets_count`) y `technical_sheets` vacío;
 * las fichas solo llegan pidiendo una marca (`trademark_id`). La web las pide por marca y categoría al navegar.
 * Aquí se pide primero el árbol y luego las fichas de cada marca (máximo 4 peticiones a la vez), y se devuelve la
 * misma respuesta con `collection.technical_sheets` completo, para que las pantallas sigan recibiendo todas las fichas.
 *
 * Las marcas se piden de a 6 a la vez (antes 4: C62026, con 14 marcas, tardaba ~16 s) y `onProgress(hechas, total)`
 * permite mostrar el avance mientras tanto.
 *
 * @param {Function} fetchOne - (id, params) => Promise con el cuerpo de la respuesta de find
 * @param {Function} [onProgress] - (done, total) => void
 */
const CONCURRENCY = 6

export const findWithAllSheets = async (fetchOne, id, onProgress) => {
  const first = await fetchOne(id)
  const collection = first?.data?.collection
  const brandIds = Object.values(collection?.tree ?? {})
    .map((trademark) => trademark?.id)
    .filter((value) => value !== undefined && value !== null)
  if (!collection || brandIds.length === 0) return first

  const results = new Array(brandIds.length)
  let next = 0
  let done = 0
  onProgress?.(0, brandIds.length)
  const worker = async () => {
    while (next < brandIds.length) {
      const index = next++
      const response = await fetchOne(id, { trademark_id: brandIds[index] })
      results[index] = response?.data?.collection?.technical_sheets ?? []
      done += 1
      onProgress?.(done, brandIds.length)
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, brandIds.length) }, worker))

  const seen = new Set()
  const sheets = []
  results.flat().forEach((sheet) => {
    if (!sheet || seen.has(sheet.id)) return
    seen.add(sheet.id)
    sheets.push(sheet)
  })
  return { ...first, data: { ...first.data, collection: { ...collection, technical_sheets: sheets } } }
}

// Fecha de inicio de la colección (settings.start_date) para ordenar; sin fecha se toma el año y número del código
// (C62026 → 2026-06) y si tampoco hay, va al final
const sortKeyOf = (collection) => {
  const start = collection?.settings?.start_date
  if (start) return String(start).slice(0, 10)
  const match = String(collection?.settings?.code ?? collection?.name ?? '').match(/(\d{1,2})(\d{4})$/)
  return match ? `${match[2]}-${match[1].padStart(2, '0')}-00` : ''
}

const byMostRecent = (a, b) => sortKeyOf(b).localeCompare(sortKeyOf(a)) || Number(b.id ?? 0) - Number(a.id ?? 0)

const CollectionManagementService = {
  /**
   * Colección con todas sus fichas técnicas (GET /management/collections/find/{id}, permiso
   * management.collections.find). Con `params` (trademark_id, category_id, subcategory_id) devuelve la respuesta tal
   * cual; sin `params` junta las fichas de todas las marcas (ver findWithAllSheets).
   */
  find: (id, params, onProgress) =>
    params ? get(`/management/collections/find/${id}`, params) : findWithAllSheets((key, query) => get(`/management/collections/find/${key}`, query), id, onProgress),

  /**
   * Guarda una ficha (POST /management/collections/save, permiso management.collections.save). Devuelve
   * { success, data } o { success: false, error } con el cuerpo del error del backend (422: { message, attributes,
   * errors }), igual que la web, para marcar los campos con error.
   */
  save: async (payload) => {
    try {
      const formData = new FormData()
      appendFormData(formData, payload)
      const response = await api.post('/management/collections/save', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      return { success: true, data: response.data.data }
    } catch (error) {
      return { success: false, error: toApiError(error) }
    }
  },

  /**
   * Colecciones para elegir (GET /collections/all). Acepta los mismos parámetros que las listas de la web
   * (search, page, per_page, column, dir, with_trashed); sin `per_page` el backend devuelve todas.
   */
  collections: (params) => get('/collections/all', params),

  /**
   * Colecciones de la más reciente a la más antigua, por fecha de inicio (settings.start_date). El backend solo
   * ordena por id, nombre, descripción o fechas de registro, y `created_at` no sigue las correrías (las de 2024 se
   * registraron después), así que se piden todas (son pocas) con el buscador del servidor y se ordenan y paginan
   * aquí. Devuelve la misma forma que /collections/all: { data: { collections, meta: { pagination } } }.
   */
  recentCollections: async (params = {}) => {
    const { search, with_trashed: withTrashed, page = 1, per_page: perPage = 10 } = params
    const response = await get('/collections/all', { ...(search ? { search } : {}), with_trashed: withTrashed ?? false })
    const all = [...(Array.isArray(response?.data?.collections) ? response.data.collections : [])].sort(byMostRecent)
    const size = Math.max(1, Number(perPage) || 10)
    const totalPages = Math.max(1, Math.ceil(all.length / size))
    const current = Math.min(Math.max(1, Number(page) || 1), totalPages)
    return {
      ...response,
      data: {
        ...response?.data,
        collections: all.slice((current - 1) * size, current * size),
        meta: { ...response?.data?.meta, pagination: { total: all.length, count: all.length, per_page: size, current_page: current, total_pages: totalPages } },
      },
    }
  },

  // Catálogos que usa la pantalla (mismas rutas que los servicios de la web)
  processes: () => get('/workflow/processes/all', { in_technical_sheet: true }),
  supplyTypes: () => get('/typification/supply_types/all', { in_technical_sheet: true }),
  garmentTypes: () => get('/typification/garment_types/all'),
  washTones: () => get('/wash_tones/all'),
  bootTypes: () => get('/typification/boot_types/all'),
  trademarks: () => get('/trademarks/all'),
  categories: () => get('/categorization/categories/all'),
  subcategories: (categoryId) => get(`/categorization/categories/subcategories/all/${categoryId}`),
  typologies: () => get('/typification/typologies/all'),
}

export default CollectionManagementService
