import { useMemo } from 'react'
import ProductsService from '../../services/products.service'

// Como busca el backend: sin importar guiones ni espacios dentro del código
const plain = (text) => text.replace(/[-\s]/g, '').toLowerCase()

/**
 * Todas las referencias, para `SearchSelectField`: se piden una sola vez, al abrir la lista (aunque después se cambie de vista o
 * de sede), y se buscan en el celular.
 *
 * @param {number} [warehouseId] - solo las que tienen unidades en esa bodega
 */
const useReferences = (warehouseId) =>
  useMemo(() => {
    let request = null
    let references = []

    const load = async () => {
      try {
        const response = await ProductsService.all({ only_codes: true, column: 'code', dir: 'asc', with_trashed: false, ...(warehouseId && { warehouse_id: warehouseId }) })
        references = (response.data?.products ?? []).map(({ id, code }) => ({ value: id, label: code, plain: plain(code) }))
      } catch (error) {
        request = null // para que al volver a abrir la lista se intente de nuevo
        throw error
      }
    }

    return {
      search: async (text) => {
        request ??= load()
        await request
        const words = (text ?? '').split(/\s+/).map(plain).filter(Boolean)
        return words.length ? references.filter((option) => words.every((word) => option.plain.includes(word))) : references
      },
      find: (id) => references.find((option) => option.value === id) ?? null,
    }
  }, [warehouseId])

export default useReferences
