import { createContext, useContext, useEffect, useMemo, useState } from 'react'

/**
 * Estado del "marco" de la app: la acción actual de la pantalla ("Listar Bancos", "Crear Banco"…), que es el título
 * del encabezado y el último tramo de la ruta de migas, como `state.action` en la web.
 */
const ChromeContext = createContext(null)

export const ChromeProvider = ({ children }) => {
  const [action, setAction] = useState(null)
  const value = useMemo(() => ({ action, setAction }), [action])
  return <ChromeContext.Provider value={value}>{children}</ChromeContext.Provider>
}

export const useChrome = () => useContext(ChromeContext)

/** Fija la acción de la página mientras la pantalla está montada: `usePageAction('Listar Bancos')`. */
export const usePageAction = (action) => {
  const { setAction } = useChrome()
  useEffect(() => {
    setAction(action ?? null)
    return () => setAction(null)
  }, [action, setAction])
}
