import Echo from 'laravel-echo'
import Pusher from 'pusher-js/react-native'
import api from '../api/api'
import { REVERB } from '../config'

/**
 * Conexión a Reverb (websocket de Laravel), igual que la web (kanri-frontend/src/utils/echo.js). El canal es privado, así
 * que Echo pide permiso a POST /broadcasting/auth; se hace con el mismo cliente axios de la app (con el token al día).
 * Sin clave configurada no se conecta y las notificaciones se actualizan al abrir la pantalla o volver a la app.
 */
let echo = null

export const realtimeEnabled = () => !!REVERB.key && !!REVERB.host

export const connectEcho = () => {
  if (echo) return echo
  if (!realtimeEnabled()) return null

  global.Pusher = Pusher
  echo = new Echo({
    broadcaster: 'reverb',
    key: REVERB.key,
    wsHost: REVERB.host,
    wsPort: REVERB.port,
    wssPort: REVERB.port,
    forceTLS: REVERB.scheme === 'https',
    enabledTransports: ['ws', 'wss'],
    authorizer: (channel) => ({
      authorize: (socketId, callback) => {
        api
          .post('/broadcasting/auth', { socket_id: socketId, channel_name: channel.name })
          .then((response) => callback(null, response.data))
          .catch((error) => callback(error))
      },
    }),
  })
  return echo
}

export const disconnectEcho = () => {
  if (!echo) return
  echo.disconnect()
  echo = null
}

/** Estado del websocket ('connected', 'connecting', 'unavailable'…) o null si no hay conexión creada. */
export const echoState = () => echo?.connector?.pusher?.connection?.state ?? null

export const reconnectEcho = () => {
  if (echo && echoState() !== 'connected') echo.connector.pusher.connect()
}
