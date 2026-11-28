import { useCallback, useRef } from 'react'
import { useToast } from '../context/ToastContext'
import { openPdf } from '../services/pdf.service'

/**
 * Abre un PDF con su dirección firmada (ver services/pdf.service.js) mostrando el error del backend en un aviso, como el
 * `.catch(setErrors)` de la web. Ignora toques repetidos mientras un PDF se está descargando.
 *
 * @returns {(url: string) => Promise<void>}
 */
const useOpenPdf = () => {
  const toast = useToast()
  const busy = useRef(false)
  return useCallback(
    async (url) => {
      if (busy.current) return
      busy.current = true
      try {
        await openPdf(url)
      } catch (error) {
        toast.error(error?.error?.message ?? error?.message ?? 'No se pudo abrir el PDF')
      } finally {
        busy.current = false
      }
    },
    [toast],
  )
}

export default useOpenPdf
