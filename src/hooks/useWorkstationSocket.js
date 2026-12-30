import { useCallback, useEffect, useRef } from 'react'
import { connectEcho, echoState } from '../utils/echo'

/**
 * Avisos en tiempo real de los puestos de un proceso (kanri-frontend/src/hooks/useWorkstationSocket.js): canal privado
 * `productivity.process.{id}`, evento `workstation.updated`. Usa la misma conexión de Reverb de las notificaciones. El
 * aviso solo trae ids ({ model_type, model_id, production_order_id, productivity_detail_id }); la pantalla decide si le
 * toca volver a pedir el puesto.
 *
 * @param {number|null} processId
 * @param {Function} onEvent - (evento) => void
 * @param {Function} onReconnect - La conexión volvió después de caerse: pudo perderse algún aviso
 * @returns {Function} () => true si los avisos están llegando (conectado y con permiso en el canal); si no, la pantalla
 *   sigue consultando cada tanto
 */
const useWorkstationSocket = (processId, onEvent, onReconnect) => {
  const handlers = useRef({ onEvent, onReconnect })
  const subscribed = useRef(false)

  useEffect(() => {
    handlers.current = { onEvent, onReconnect }
  }, [onEvent, onReconnect])

  useEffect(() => {
    if (!processId) return undefined
    const echo = connectEcho()
    if (!echo) return undefined

    const channel = `productivity.process.${processId}`
    echo
      .private(channel)
      .listen('.workstation.updated', (event) => handlers.current.onEvent?.(event))
      .subscribed(() => {
        subscribed.current = true
      })
      .error(() => {
        subscribed.current = false
      })

    const connection = echo.connector?.pusher?.connection
    let connected = connection?.state === 'connected'
    const onConnected = () => {
      if (connected) handlers.current.onReconnect?.()
      connected = true
    }
    connection?.bind('connected', onConnected)

    return () => {
      subscribed.current = false
      connection?.unbind('connected', onConnected)
      echo.leave(channel)
    }
  }, [processId])

  return useCallback(() => subscribed.current && echoState() === 'connected', [])
}

export default useWorkstationSocket
