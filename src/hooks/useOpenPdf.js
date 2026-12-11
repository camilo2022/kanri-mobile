import { useCallback, useRef } from 'react'
import { useToast } from '../context/ToastContext'
import { openPdf } from '../services/pdf.service'

/**
 * Abre un PDF con su dirección firmada (ver services/pdf.service.js) mostrando el error del backend en un aviso, como el
 * `.catch(setErrors)` de la web. Ignora toques repetidos mientras un PDF se está descargando.
 *
 * `options.onDownloaded`: ver openPdf (el chat lo usa para quitar «Blessi está preparando tu documento…»).
 *
 * @returns {(url: string, options?: { onDownloaded?: () => (void|Promise<void>) }) => Promise<void>}
 */
const useOpenPdf = () => {
  const toast = useToast()
  const busy = useRef(false)
  return useCallback(
    async (url, options) => {
      if (busy.current) return
      busy.current = true
      try {
        await openPdf(url, options)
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
