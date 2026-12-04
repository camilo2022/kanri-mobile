import { AppState, Platform } from 'react-native'
import Constants from 'expo-constants'
import * as Haptics from 'expo-haptics'
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio'
import * as Notifications from 'expo-notifications'
import NotificationsService from '../services/notifications.service'
import { plainText } from './notificationText'

/**
 * Avisos de una notificación nueva:
 * - con la app abierta: vibración + sonido "pling" (assets/sounds/pling.wav) + el numerito de la campana;
 * - con la app fuera (segundo plano): notificación del sistema con título y vista previa del mensaje, con el mismo sonido.
 * El sonido propio del sistema solo se oye en una build (el plugin expo-notifications de app.json); en Expo Go suena el
 * sonido por defecto del teléfono.
 */
export const CHANNEL_ID = 'kanri-notifications'
// Valores de AndroidImportance.MAX y AndroidNotificationVisibility.PUBLIC (el linter no los ve en el namespace)
const IMPORTANCE_MAX = 5
const VISIBILITY_PUBLIC = 1

let player = null

export const playPling = async () => {
  try {
    await setAudioModeAsync({ playsInSilentMode: true })
    player?.remove()
    player = createAudioPlayer(require('../../assets/sounds/pling.wav'))
    player.play()
  } catch {
    // Sin sonido no pasa nada: la vibración y el numerito igual avisan
  }
}

export const vibrate = async () => {
  try {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
  } catch {
    // El dispositivo puede no tener vibración
  }
}

/** Cómo se comportan las notificaciones del sistema: con la app abierta no hay banner ni sonido del sistema (ya avisa la app), fuera sí. */
export const configureNotifications = () => {
  Notifications.setNotificationHandler({
    handleNotification: async () => {
      const open = AppState.currentState === 'active'
      return { shouldShowBanner: !open, shouldShowList: !open, shouldPlaySound: !open, shouldSetBadge: true }
    },
  })
}

// Con el celular registrado para el push, el backend avisa aunque la app esté fuera: no se duplica con el aviso local
let pushRegistered = false

/** Canal de Android y permiso. Se pide al entrar a las notificaciones, no al abrir la app. */
export const ensureNotificationPermission = async () => {
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
        name: 'Notificaciones de KANRI',
        importance: IMPORTANCE_MAX,
        sound: 'pling.wav',
        vibrationPattern: [0, 250, 150, 250],
        lockscreenVisibility: VISIBILITY_PUBLIC,
      })
    }
    const current = await Notifications.getPermissionsAsync()
    if (current.granted) return true
    if (!current.canAskAgain) return false
    const asked = await Notifications.requestPermissionsAsync()
    return asked.granted
  } catch {
    return false
  }
}

/** Notificación del sistema con la vista previa (la app está en segundo plano). */
export const showLocalNotification = async (notification, unread) => {
  if (pushRegistered) return
  try {
    const granted = await ensureNotificationPermission()
    if (!granted) return
    await Notifications.scheduleNotificationAsync({
      content: {
        title: notification.title,
        body: plainText(notification.message),
        data: { id: notification.id, path: notification.path ?? null, model_type: notification.model_type ?? null, model_id: notification.model_id ?? null },
        sound: 'pling.wav',
        ...(typeof unread === 'number' ? { badge: unread } : {}),
      },
      trigger: Platform.OS === 'android' ? { channelId: CHANNEL_ID } : null,
    })
  } catch {
    // Sin permiso o sin canal: la notificación igual queda en la lista
  }
}

export const setBadge = async (count) => {
  try {
    await Notifications.setBadgeCountAsync(count)
  } catch {
    // Algunos launchers de Android no muestran el número
  }
}

/**
 * Registra el celular para el push: crea el canal de Android, pide el permiso, obtiene el token de Expo y lo guarda en la
 * sesión (PUT /auth/push_token). Solo funciona en una build con las credenciales de Firebase/Apple en EAS; en Expo Go
 * (Android) o sin credenciales falla en silencio y la app sigue avisando con la app abierta. Cerrar sesión borra el token
 * en el backend junto con la sesión, así que no hay que desregistrar.
 */
export const registerForPush = async () => {
  try {
    const granted = await ensureNotificationPermission()
    if (!granted) return false
    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId
    const { data } = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined)
    await NotificationsService.registerPush(data, Platform.OS === 'ios' ? 'ios' : 'android')
    pushRegistered = true
    return true
  } catch {
    pushRegistered = false
    return false
  }
}

export const forgetPushRegistration = () => {
  pushRegistered = false
}
