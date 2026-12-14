/**
 * Edición parcial (igual que kanri-frontend/src/utils/changedFields.js): al editar solo se manda lo que cambió
 * respecto al registro guardado. Texto/número/booleano se comparan como texto recortado (null = vacío, fechas
 * AAAA-MM-DD, horas HH:MM); los arreglos como conjuntos y los objetos por sus llaves (si algo cambió va completo).
 */
const canonical = (value) => {
  if (Array.isArray(value)) return value.map(canonical)

  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, canonical(value[key])]),
    )
  }

  return value
}

const normalize = (value) => {
  if (value && typeof value === 'object') return JSON.stringify(canonical(value))

  const text = String(value ?? '').trim()

  if (/^\d{4}-\d{2}-\d{2}[ T]00:00:00/.test(text)) return text.slice(0, 10)
  if (/^\d{2}:\d{2}:00$/.test(text)) return text.slice(0, 5)

  return text
}

const same = (a, b) => normalize(a) === normalize(b)

export const changedFields = (data, record) =>
  Object.fromEntries(
    Object.entries(data).filter(([key, value]) => {
      if (Array.isArray(value)) {
        return (
          JSON.stringify([...value].sort()) !== JSON.stringify([...(record?.[key] ?? [])].sort())
        )
      }

      if (value && typeof value === 'object') {
        return Object.entries(value).some(([name, item]) => !same(item, record?.[key]?.[name]))
      }

      return !same(value, record?.[key])
    }),
  )

/** Aviso cuando no hay nada que mandar (no se llama a la API). */
export const NO_CHANGES_MESSAGE = 'No hiciste ningún cambio para actualizar.'

/** 422 de «sin cambios» / «sin campos» (llave `fields`): es un aviso, no un error. */
export const isNoChanges = (error) => Array.isArray(error?.errors?.fields)

export const noChangesMessage = (error) => error?.errors?.fields?.[0] ?? NO_CHANGES_MESSAGE

export const isEmpty = (payload) => !payload || Object.keys(payload).length === 0
