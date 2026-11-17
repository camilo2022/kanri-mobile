import { useEffect, useState } from 'react'
import { useToast } from '../../context/ToastContext'
import RulesService from '../../services/rules.service'

/**
 * Configuración del ítem de reglas: campos disponibles (`model_types`) y pesos guardados (`item.settings`).
 * Se pide con una página de 1 registro: el backend devuelve estos datos siempre, sin importar la paginación.
 */
const useRuleCatalog = () => {
  const toast = useToast()
  const [state, setState] = useState({ loading: true, item: null, models: null })

  useEffect(() => {
    let active = true
    RulesService.all({ per_page: 1, with_trashed: false })
      .then((response) => {
        if (active) setState({ loading: false, item: response.data?.item ?? null, models: response.data?.model_types ?? {} })
      })
      .catch((error) => {
        if (!active) return
        setState({ loading: false, item: null, models: {} })
        toast.error(error?.error?.message ?? 'No se pudo cargar la configuración de reglas')
      })
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return state
}

export default useRuleCatalog
