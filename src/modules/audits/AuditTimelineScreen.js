import { useCallback, useEffect, useMemo, useState } from 'react'
import { RefreshControl, ScrollView, Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import api, { toApiError } from '../../api/api'
import { useAuth } from '../../context/AuthContext'
import { usePageAction } from '../../context/ChromeContext'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius, NAV_SPACE } from '../../theme/layout'
import AuditChanges, { changedFields, parseDevice } from '../../components/AuditChanges'
import Button from '../../components/Button'
import EmptyState from '../../components/EmptyState'
import ErrorState from '../../components/ErrorState'
import IconBadge from '../../components/IconBadge'
import NotAvailable from '../../components/NotAvailable'
import Spinner from '../../components/Spinner'
import StatusPill from '../../components/StatusPill'

/**
 * Historial de cambios de un registro (views/pages/logs/Timeline.js y components/AuditTimelineButton.js de la web):
 * GET <path>/audit/{id}?page&per_page → { audits, meta.pagination } (AuditTimelineRequest ya no acepta `part` ni la
 * respuesta trae `parts`). Los eventos se agrupan por día, cada uno con su ícono, "quién hizo qué" (parte y registro),
 * la hora (un rango si son clics de +1/−1 seguidos), los cambios y el IP, dispositivo y ruta.
 * Necesita el permiso de auditoría de la pantalla que lo abre (`permission`, p. ej. products.audit), igual que el botón de la web.
 *
 * Lo abre cualquier listado con `open(router, '/audit_timeline', { path: '/users', permission: 'users.audit', id: 5, title: 'correo' })`.
 * Rutas con historial en el backend: /users, /products, /technical_sheets/production_orders y la de órdenes de producción.
 */
const EVENTS = {
  created: { label: 'Creó', icon: 'plus-circle', tone: 'success' },
  updated: { label: 'Editó', icon: 'edit-3', tone: 'info' },
  // Mismos términos de la interfaz: los registros se desactivan y activan (no se eliminan)
  deleted: { label: 'Desactivó', icon: 'trash-2', tone: 'danger' },
  restored: { label: 'Activó', icon: 'rotate-ccw', tone: 'warning' },
  attach: { label: 'Asignó', icon: 'link', tone: 'gray' },
  detach: { label: 'Quitó', icon: 'link-2', tone: 'gray' },
  sync: { label: 'Sincronizó', icon: 'refresh-cw', tone: 'gray' },
  units: { label: 'Registró unidades', icon: 'hash', tone: 'purple' },
}

// Desde dónde se hizo el cambio (la etiqueta de origen de la línea de tiempo de la web)
const ORIGINS = {
  web: { label: 'Web', tone: 'info' },
  mobile: { label: 'Móvil', tone: 'success' },
  ai: { label: 'IA', tone: 'purple' },
  mcp: { label: 'MCP', tone: 'purple' },
  api: { label: 'API', tone: 'gray' },
  system: { label: 'Sistema', tone: 'gray' },
}

const PER_PAGE = 20

const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 48 + NAV_SPACE, gap: 12 },
  subtitle: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: t.infoSoft, borderRadius: radius.input, padding: 12 },
  subtitleText: { flex: 1, fontFamily: font.poppinsSemi, fontSize: 13, color: t.navyText },
  day: { fontFamily: font.montserratBold, fontSize: 12, letterSpacing: 0.5, color: t.blue, textTransform: 'uppercase', marginTop: 6 },
  card: { backgroundColor: t.surface, borderRadius: radius.card, padding: 14, gap: 8, ...cardShadow },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  headBody: { flex: 1, gap: 2 },
  who: { fontFamily: font.inter, fontSize: 14, color: t.gray700, lineHeight: 20 },
  whoBold: { fontFamily: font.interBold, color: t.textEmphasis },
  time: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  clicks: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  footer: { gap: 2, borderTopWidth: 1, borderTopColor: t.border, paddingTop: 8 },
  footerText: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  footerBold: { fontFamily: font.interSemi, color: t.gray700 },
  error: { fontFamily: font.inter, fontSize: 13, color: t.danger },
  center: { alignItems: 'center', paddingVertical: 36, gap: 10 },
  centerText: { fontFamily: font.montserratBold, fontSize: 11, letterSpacing: 1.5, color: t.gray500 },
})

// Las fechas llegan como 'AAAA-MM-DD HH:mm:ss' ya en la hora de la aplicación: se muestran tal cual (sin desfase)
const parts = (value) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(value ?? '')
  return match ? match.slice(1).map(Number) : null
}

const dayLabel = (value) => {
  const p = parts(value)
  if (!p) return String(value ?? '')
  const text = new Intl.DateTimeFormat('es-CO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(p[0], p[1] - 1, p[2])))
  return text.charAt(0).toUpperCase() + text.slice(1)
}

const timeLabel = (value) => {
  const p = parts(value)
  if (!p) return ''
  const two = (n) => String(n).padStart(2, '0')
  const hour = p[3] % 12 || 12
  return `${two(hour)}:${two(p[4])}:${two(p[5])} ${p[3] < 12 ? 'a. m.' : 'p. m.'}`
}

const routeOf = (url) => (url ? url.replace(/^https?:\/\/[^/]+/, '') : null)

const Item = ({ audit, styles }) => {
  const event = EVENTS[audit.event] ?? EVENTS.updated
  const hasChanges = changedFields(audit).length > 0
  const origin = ORIGINS[audit.origin]
  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <IconBadge icon={event.icon} tone={event.tone} size={40} />
        <View style={styles.headBody}>
          <Text style={styles.who}>
            <Text style={styles.whoBold}>{audit.user}</Text> {event.label.toLowerCase()}
            {audit.part ? ` · ${audit.part}` : ''}
            {audit.record ? <Text style={styles.whoBold}> {audit.record}</Text> : null}
          </Text>
          <Text style={styles.time}>
            {audit.started_at ? `${timeLabel(audit.started_at)} a ` : ''}
            {timeLabel(audit.created_at)}
          </Text>
        </View>
        {origin ? <StatusPill label={origin.label} tone={origin.tone} dot={false} /> : null}
      </View>
      {audit.clicks ? (
        <Text style={styles.clicks}>
          {audit.clicks.plus} {audit.clicks.plus === 1 ? 'clic' : 'clics'} de +1 · {audit.clicks.minus} {audit.clicks.minus === 1 ? 'clic' : 'clics'} de −1
        </Text>
      ) : null}
      {hasChanges ? <AuditChanges audit={audit} /> : null}
      <View style={styles.footer}>
        <Text style={styles.footerText}>
          <Text style={styles.footerBold}>IP: </Text>
          {audit.ip_address || 'No registrada'}
        </Text>
        <Text style={styles.footerText}>
          <Text style={styles.footerBold}>Dispositivo: </Text>
          {parseDevice(audit.user_agent) || 'No registrado'}
        </Text>
        <Text style={styles.footerText}>
          <Text style={styles.footerBold}>Ruta: </Text>
          {routeOf(audit.url) || 'No registrada'}
        </Text>
      </View>
    </View>
  )
}

const AuditTimelineScreen = ({ path, permission, id, title }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const { can } = useAuth()
  const [audits, setAudits] = useState([])
  const [pagination, setPagination] = useState(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState(null)

  usePageAction('Historial de cambios')

  const fetchPage = useCallback(
    async (page) => {
      setError(null)
      try {
        const response = await api.get(`${path}/audit/${id}`, { params: { page, per_page: PER_PAGE } })
        const data = response.data?.data ?? {}
        setAudits((previous) => (page === 1 ? (data.audits ?? []) : [...previous, ...(data.audits ?? [])]))
        setPagination(data.meta?.pagination ?? null)
      } catch (failure) {
        setError(toApiError(failure)?.error?.message ?? toApiError(failure)?.message ?? 'No se pudo cargar el historial')
      }
    },
    [path, id],
  )

  useEffect(() => {
    const run = async () => {
      await fetchPage(1)
      setLoading(false)
    }
    run()
  }, [fetchPage])

  const refresh = async () => {
    setRefreshing(true)
    await fetchPage(1)
    setRefreshing(false)
  }

  const loadMore = async () => {
    setLoading(true)
    await fetchPage((pagination?.current_page ?? 1) + 1)
    setLoading(false)
  }

  const days = useMemo(() => {
    const groups = []
    audits.forEach((audit) => {
      const key = String(audit.created_at ?? '').slice(0, 10)
      const last = groups[groups.length - 1]
      if (last && last.key === key) last.items.push(audit)
      else groups.push({ key, label: dayLabel(audit.created_at), items: [audit] })
    })
    return groups
  }, [audits])

  const hasMore = pagination && pagination.current_page < pagination.total_pages

  if (!can(permission)) return <NotAvailable />

  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}>
      <View style={styles.subtitle}>
        <Feather name="clock" size={16} color={theme.navyText} />
        <Text style={styles.subtitleText} numberOfLines={1}>
          Historial de cambios{title ? ` · ${title}` : ''}
        </Text>
      </View>

      {/* Sin historial cargado, el error ocupa la pantalla con "Reintentar" (como las listas); si ya había, solo el aviso */}
      {error && audits.length === 0 ? <ErrorState error={error} onRetry={refresh} compact /> : error ? <Text style={styles.error}>{error}</Text> : null}

      {!loading && pagination && !error && audits.length === 0 ? <EmptyState icon="clock" title="Sin cambios guardados" text="Este registro no tiene cambios guardados." /> : null}

      {days.map((day) => (
        <View key={day.key} style={{ gap: 10 }}>
          <Text style={styles.day}>{day.label}</Text>
          {day.items.map((audit) => (
            <Item key={audit.id} audit={audit} styles={styles} />
          ))}
        </View>
      ))}

      {loading ? (
        <View style={styles.center}>
          <Spinner screen>
            <Text style={styles.centerText}>CARGANDO DATOS...</Text>
          </Spinner>
        </View>
      ) : null}

      {hasMore && !loading ? <Button variant="light" icon="chevron-down" title="Ver más" onPress={loadMore} /> : null}
    </ScrollView>
  )
}

export default AuditTimelineScreen
