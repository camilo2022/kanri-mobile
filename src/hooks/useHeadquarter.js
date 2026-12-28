import { useCallback, useEffect, useSyncExternalStore } from 'react'
import { useAuth } from '../context/AuthContext'
import { getItem, removeItem, setItem } from '../utils/storage'

const NONE = []

// SecureStore solo admite letras, números, punto, guion y guion bajo en la llave
const keyOf = (userId) => `headquarter_id.${userId}`

// Una sola copia para toda la app: al elegir otra sede se enteran a la vez el menú y la pantalla abierta
let state = { user_id: null, id: null, ready: false }
const listeners = new Set()
const update = (next) => {
  state = next
  listeners.forEach((listener) => listener())
}
const subscribe = (listener) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
const snapshot = () => state

const load = async (userId) => {
  if (!userId || state.user_id === userId) return
  update({ user_id: userId, id: null, ready: false })
  let id = null
  try {
    id = await getItem(keyOf(userId))
  } catch {
    // Sin almacenamiento: la sede queda solo mientras la app esté abierta
  }
  if (state.user_id === userId && !state.ready) update({ user_id: userId, id, ready: true })
}

/**
 * Sede con la que está trabajando el usuario (useHeadquarter.js de la web). Se guarda en el celular, una por usuario, y
 * siempre se compara con las sedes que tiene asignadas: si no ha elegido o le quitaron la guardada (se descarta),
 * trabaja con la primera.
 *
 * Quien pida datos con `headquarter_id` debe usarlo como `key` o dependencia, para volver a pedirlos al cambiar.
 */
const useHeadquarter = () => {
  const { user } = useAuth()
  const userId = user?.id
  const headquarters = user?.employee?.headquarters ?? NONE
  const current = useSyncExternalStore(subscribe, snapshot, snapshot)
  const mine = current.user_id === userId
  const ready = mine && current.ready

  useEffect(() => {
    load(userId)
  }, [userId])

  const find = (id) => headquarters.find((item) => String(item.id) === String(id))
  const saved = ready && current.id !== null ? find(current.id) : undefined
  const lost = ready && current.id !== null && !saved

  useEffect(() => {
    if (!lost) return
    update({ user_id: userId, id: null, ready: true })
    removeItem(keyOf(userId)).catch(() => {})
  }, [lost, userId])

  const select = useCallback(
    (id) => {
      update({ user_id: userId, id, ready: true })
      setItem(keyOf(userId), String(id)).catch(() => {})
    },
    [userId],
  )

  // Mientras se lee la guardada no se adelanta la primera: con varias podría no ser la suya
  const headquarter = saved ?? (ready || headquarters.length === 1 ? (headquarters[0] ?? null) : null)

  return { headquarters, headquarter, headquarter_id: headquarter?.id ?? null, loading: !ready && headquarters.length > 1, select }
}

export default useHeadquarter
