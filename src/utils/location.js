import { Linking, Platform } from 'react-native'

// Módulo nativo: en una app instalada antes de agregarlo, `require` falla y se avisa en vez de cerrarse
let Location = null
try {
  Location = require('expo-location')
} catch {
  Location = null
}

const TIMEOUT = 20000

const wait = (promise) => {
  let timer
  const limit = new Promise((resolve, reject) => {
    timer = setTimeout(() => reject({ timeout: true }), TIMEOUT)
  })
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer))
}

const openLocationSettings = () => (Platform.OS === 'android' ? Linking.sendIntent('android.settings.LOCATION_SOURCE_SETTINGS').catch(() => Linking.openSettings()) : Linking.openSettings())

/**
 * Ubicación actual del celular, pedida en el momento: nunca una guardada ni una aproximación propia. Si no se puede,
 * rechaza con { message, openSettings? }: el texto listo para mostrar y, si se arregla en los ajustes, cómo abrirlos.
 *
 * @returns {Promise<{ latitude, longitude, approximate, openSettings }>} `approximate`: el permiso es solo de ubicación
 *   aproximada (el sistema entrega un punto que puede estar a kilómetros)
 */
export const getPosition = async () => {
  if (!Location) throw { message: 'Esta versión de la app no puede usar la ubicación. Instala la versión más reciente de KANRI.' }

  let permission
  try {
    permission = await Location.requestForegroundPermissionsAsync()
  } catch {
    throw { message: 'No se pudo pedir el permiso de ubicación. Inténtalo de nuevo.' }
  }
  if (!permission.granted) {
    throw permission.canAskAgain
      ? { message: 'Sin el permiso de ubicación no se puede registrar la visita. Inténtalo de nuevo y acéptalo.' }
      : { message: 'El permiso de ubicación está bloqueado. Actívalo en los ajustes de la app e inténtalo de nuevo.', openSettings: () => Linking.openSettings() }
  }

  if (!(await Location.hasServicesEnabledAsync().catch(() => true))) {
    throw { message: 'El GPS del celular está apagado. Enciéndelo e inténtalo de nuevo.', openSettings: openLocationSettings }
  }

  try {
    const { coords } = await wait(Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }))
    return {
      latitude: coords.latitude,
      longitude: coords.longitude,
      approximate: permission.android?.accuracy === 'coarse' || permission.ios?.accuracy === 'reduced',
      openSettings: () => Linking.openSettings(),
    }
  } catch (error) {
    throw {
      message: error?.timeout
        ? 'El GPS tardó demasiado en responder. Acércate a una ventana o a un lugar abierto e inténtalo de nuevo.'
        : 'No se pudo obtener tu ubicación. Revisa que el GPS esté encendido e inténtalo de nuevo.',
    }
  }
}
