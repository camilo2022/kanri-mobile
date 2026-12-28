import { Linking } from 'react-native'
import { getPosition } from '../../utils/location'

/**
 * Ubicación actual para centrar el mapa. Se pide solo al tocar el botón, no se guarda ni se envía a ninguna parte. Usa
 * `getPosition` (utils/location.js); aquí solo se revisa antes el permiso, porque su aviso habla de registrar la visita.
 */
export const locateMe = async () => {
  let permission = null
  try {
    permission = await require('expo-location').requestForegroundPermissionsAsync()
  } catch {
    // Sin el módulo, o si no se pudo pedir el permiso, getPosition responde con el motivo
  }
  if (permission && !permission.granted) {
    throw permission.canAskAgain
      ? { message: 'Sin el permiso de ubicación no se puede mostrar dónde estás. Tócalo de nuevo y acéptalo.' }
      : { message: 'El permiso de ubicación está bloqueado. Actívalo en los ajustes de la app.', openSettings: () => Linking.openSettings() }
  }
  return getPosition()
}
