import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useFocusEffect } from 'expo-router'

/**
 * Estado del "marco" de la app: la acción actual de la pantalla ("Listar Bancos", "Crear Banco"…), que es el título
 * del encabezado y el último tramo de la ruta de migas, como `state.action` en la web.
 *
 * Cada `usePageAction` registra su título mientras su pantalla está enfocada; se muestra el del componente montado más
 * recientemente. Así, al volver de un formulario (otra pantalla o uno abierto dentro de la misma) se recupera el título
 * de la pantalla anterior ("Listar Colores", "Validaciones del teléfono") en vez de quedar el del módulo.
 */
const ChromeContext = createContext(null)

let sequence = 0

export const ChromeProvider = ({ children }) => {
  const [entries, setEntries] = useState([])
  // Pantallas enfocadas que piden ocultar el menú de abajo
  const [navHiders, setNavHiders] = useState([])
  const api = useMemo(
    () => ({
      put: (id, action) =>
        setEntries((list) => {
          const found = list.find((entry) => entry.id === id)
          if (found && found.action === action) return list
          return [...list.filter((entry) => entry.id !== id), { id, action }]
        }),
      update: (id, action) =>
        setEntries((list) => (list.some((entry) => entry.id === id && entry.action !== action) ? list.map((entry) => (entry.id === id ? { id, action } : entry)) : list)),
      hideNav: (id) => setNavHiders((list) => (list.includes(id) ? list : [...list, id])),
      showNav: (id) => setNavHiders((list) => (list.includes(id) ? list.filter((item) => item !== id) : list)),
      remove: (id) => setEntries((list) => (list.some((entry) => entry.id === id) ? list.filter((entry) => entry.id !== id) : list)),
    }),
    [],
  )
  const action = useMemo(() => {
    let top = null
    entries.forEach((entry) => {
      if (!top || entry.id > top.id) top = entry
    })
    return top?.action ?? null
  }, [entries])
  const navHidden = navHiders.length > 0
  const value = useMemo(() => ({ action, navHidden, ...api }), [action, navHidden, api])
  return <ChromeContext.Provider value={value}>{children}</ChromeContext.Provider>
}

export const useChrome = () => useContext(ChromeContext)

/** Oculta el menú fijo de abajo mientras la pantalla que lo usa está montada y enfocada (escáner, registrar trabajo). */
export const useHiddenNav = () => {
  const { hideNav, showNav } = useChrome()
  const [id] = useState(() => ++sequence)
  useFocusEffect(
    useCallback(() => {
      hideNav(id)
      return () => showNav(id)
    }, [id, hideNav, showNav]),
  )
}

/** Fija la acción de la página mientras la pantalla está enfocada: `usePageAction('Listar Bancos')`. */
export const usePageAction = (action) => {
  const { put, update, remove } = useChrome()
  // Orden de montaje: el padre se dibuja antes que lo que abre encima, así el más nuevo gana
  const [id] = useState(() => ++sequence)
  const text = action ?? null
  const latest = useRef(text)
  // El texto se actualiza aparte para no reordenar al cambiar
  useEffect(() => {
    latest.current = text
    update(id, text)
  }, [id, text, update])
  useFocusEffect(
    useCallback(() => {
      put(id, latest.current)
      return () => remove(id)
    }, [id, put, remove]),
  )
}
