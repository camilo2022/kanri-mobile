import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { AppState } from 'react-native'
import NotificationsService from '../services/notifications.service'
import { connectEcho, disconnectEcho, realtimeEnabled, reconnectEcho } from '../utils/echo'
import { configureNotifications, forgetPushRegistration, playPling, registerForPush, setBadge, showLocalNotification, vibrate } from '../utils/notificationAlerts'
import { useAuth } from './AuthContext'
import { useToast } from './ToastContext'

/**
 * Notificaciones del usuario: lista (de la más nueva a la más antigua), cuántas faltan por leer (el numerito de la
 * campana) y el aviso de las que llegan.
 *
 * La fuente de verdad es GET /notifications/all (`meta.unread`). El websocket de Reverb (canal privado del usuario) solo
 * avisa que algo cambió y se vuelve a pedir la primera página, como hace la campana de la web. Sin Reverb configurado, o
 * con el websocket caído, se pide cada 45 s mientras la app está abierta y siempre al volver a ella.
 * Cada notificación nueva sin leer avisa una sola vez: con la app abierta vibra, suena y sale un aviso arriba; con la
 * app en segundo plano sale la notificación del sistema con la vista previa.
 */
const NotificationsContext = createContext(null)

const PER_PAGE = 15
const POLL_MS = 45000

const merge = (first, rest) => {
  const seen = new Set(first.map((item) => item.id))
  return [...first, ...rest.filter((item) => !seen.has(item.id))]
}

const nowText = () => new Date().toISOString().slice(0, 19).replace('T', ' ')

// El estado vive en un componente con `key` por usuario: al cerrar sesión o cambiar de usuario empieza de cero
const NotificationsState = ({ userId, children }) => {
  const toast = useToast()
  const [items, setItems] = useState([])
  const [unread, setUnread] = useState(0)
  const [pagination, setPagination] = useState({ current_page: 0, total_pages: 0 })
  const [loading, setLoading] = useState(!!userId)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState(null)
  const known = useRef(null)
  const refreshing = useRef(false)

  useEffect(() => {
    configureNotifications()
  }, [])

  // Avisa de las nuevas sin leer que no se habían visto (la primera carga solo anota las que ya existen)
  const alertNew = useCallback(
    (list, count) => {
      if (known.current === null) {
        known.current = new Set(list.map((item) => item.id))
        return
      }
      const fresh = list.filter((item) => !known.current.has(item.id) && !item.read_at)
      list.forEach((item) => known.current.add(item.id))
      if (fresh.length === 0) return
      if (AppState.currentState === 'active') {
        vibrate()
        playPling()
        toast.info(fresh.length === 1 ? fresh[0].title : `${fresh[0].title} y ${fresh.length - 1} más`)
      } else {
        fresh.slice(0, 3).forEach((item) => showLocalNotification(item, count))
      }
    },
    [toast],
  )

  const refresh = useCallback(async () => {
    if (!userId || refreshing.current) return
    refreshing.current = true
    try {
      const response = await NotificationsService.all({ per_page: PER_PAGE, page: 1 })
      const list = response.data?.notifications ?? []
      const count = response.data?.meta?.unread ?? 0
      setItems((current) => merge(list, current))
      setUnread(count)
      setPagination((current) => (current.current_page > 1 ? current : (response.data?.meta?.pagination ?? current)))
      setError(null)
      alertNew(list, count)
    } catch (failure) {
      setError(failure?.error?.message ?? failure?.message ?? 'No se pudieron cargar las notificaciones')
    } finally {
      refreshing.current = false
    }
  }, [userId, alertNew])

  const reload = useCallback(async () => {
    setLoading(true)
    await refresh()
    setLoading(false)
  }, [refresh])

  const loadMore = useCallback(async () => {
    if (loadingMore || pagination.current_page >= pagination.total_pages) return
    setLoadingMore(true)
    try {
      const response = await NotificationsService.all({ per_page: PER_PAGE, page: pagination.current_page + 1 })
      setItems((current) => merge(current, response.data?.notifications ?? []))
      setPagination(response.data?.meta?.pagination ?? pagination)
      setUnread(response.data?.meta?.unread ?? 0)
    } catch (failure) {
      toast.error(failure?.error?.message ?? 'No se pudieron cargar más notificaciones')
    } finally {
      setLoadingMore(false)
    }
  }, [loadingMore, pagination, toast])

  const markAsRead = useCallback(
    async (notification) => {
      if (!notification || notification.read_at) return
      const now = nowText()
      setItems((current) => current.map((item) => (item.id === notification.id ? { ...item, read_at: now } : item)))
      setUnread((count) => Math.max(0, count - 1))
      try {
        await NotificationsService.update(notification.id)
      } catch {
        refresh()
      }
    },
    [refresh],
  )

  const markAllAsRead = useCallback(async () => {
    const now = nowText()
    setItems((current) => current.map((item) => (item.read_at ? item : { ...item, read_at: now })))
    setUnread(0)
    try {
      await NotificationsService.updateAll({ per_page: PER_PAGE })
    } catch (failure) {
      toast.error(failure?.error?.message ?? 'No se pudieron marcar como leídas')
      refresh()
    }
  }, [refresh, toast])

  // Al iniciar sesión: primera carga
  useEffect(() => {
    if (!userId) return undefined
    let active = true
    const firstLoad = async () => {
      await refresh()
      if (active) setLoading(false)
    }
    firstLoad()
    return () => {
      active = false
    }
  }, [userId, refresh])

  // Con sesión: registrar el celular para el push. Sin sesión: se quita el numerito del ícono de la app
  useEffect(() => {
    if (userId) {
      registerForPush()
      return undefined
    }
    forgetPushRegistration()
    setBadge(0)
    return undefined
  }, [userId])

  // El numerito del ícono de la app (iPhone) sigue al contador
  useEffect(() => {
    if (userId) setBadge(unread)
  }, [unread, userId])

  // Tiempo real: el evento solo dispara la recarga de la primera página
  useEffect(() => {
    if (!userId) return undefined
    const echo = connectEcho()
    if (!echo) return undefined
    const channel = `App.Models.User.${userId}`
    echo
      .private(channel)
      .listen('.notification.sent', () => refresh())
      .listen('.notification.read', (event) => {
        if (event?.all) setItems((current) => current.map((item) => (item.read_at ? item : { ...item, read_at: nowText() })))
        refresh()
      })
    return () => {
      echo.leave(channel)
      disconnectEcho()
    }
  }, [userId, refresh])

  // Al volver a la app: reconectar el websocket y recoger lo que llegó mientras dormía
  useEffect(() => {
    if (!userId) return undefined
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return
      reconnectEcho()
      refresh()
    })
    return () => subscription.remove()
  }, [userId, refresh])

  // Sin Reverb: se consulta cada tanto mientras la app está abierta
  useEffect(() => {
    if (!userId || realtimeEnabled()) return undefined
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') refresh()
    }, POLL_MS)
    return () => clearInterval(timer)
  }, [userId, refresh])

  const value = useMemo(
    () => ({
      items,
      unread,
      loading,
      loadingMore,
      error,
      hasMore: pagination.current_page < pagination.total_pages,
      refresh: reload,
      loadMore,
      markAsRead,
      markAllAsRead,
    }),
    [items, unread, loading, loadingMore, error, pagination, reload, loadMore, markAsRead, markAllAsRead],
  )

  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>
}

export const NotificationsProvider = ({ children }) => {
  const { status, user } = useAuth()
  const userId = status === 'signedIn' ? (user?.id ?? null) : null
  return (
    <NotificationsState key={userId ?? 'signed-out'} userId={userId}>
      {children}
    </NotificationsState>
  )
}

export const useNotifications = () => useContext(NotificationsContext)
