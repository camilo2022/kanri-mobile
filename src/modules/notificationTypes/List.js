import { useCallback, useEffect, useRef, useState } from 'react'
import { RefreshControl, ScrollView, Text, View } from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { usePageAction } from '../../context/ChromeContext'
import NotificationTypesService from '../../services/notificationTypes.service'
import { open } from '../../navigation/params'
import { useStyles } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius, size, NAV_SPACE, navInsetOf } from '../../theme/layout'
import ActionSheet from '../../components/ActionSheet'
import EmptyState from '../../components/EmptyState'
import ErrorState from '../../components/ErrorState'
import MoreDots from '../../components/MoreDots'
import NavIcon from '../../components/NavIcon'
import PressableScale from '../../components/PressableScale'
import Reveal from '../../components/Reveal'
import SearchInput from '../../components/SearchInput'
import Spinner from '../../components/Spinner'
import { colorOf, conditionText, groupAlerts } from './notificationTypesModel'

/**
 * Eventos (List.js de la web): las alertas de notificación agrupadas por evento. Cada alerta muestra su ícono y color,
 * su nombre y la condición en que se dispara; tocarla abre sus acciones (Configurar, historial). Cada evento tiene sus
 * tres puntos: tocarlo abre el menú con "Nueva alerta".
 */
const PERM = 'notification_types.'

const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 130 + NAV_SPACE, gap: 12 },
  count: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  event: { backgroundColor: t.surface, borderRadius: radius.card, padding: 14, gap: 10, ...cardShadow },
  eventHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  eventName: { flex: 1, fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
  alert: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: t.bg, borderRadius: radius.input, borderWidth: 1, borderColor: t.border, padding: 10 },
  tile: { width: size.iconBox - 4, height: size.iconBox - 4, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, gap: 2 },
  name: { fontFamily: font.montserratBold, fontSize: 14, color: t.textEmphasis },
  condition: { fontFamily: font.inter, fontSize: 12, color: t.gray600 },
  center: { alignItems: 'center', paddingVertical: 48, gap: 10 },
  centerText: { fontFamily: font.montserratBold, fontSize: 11, letterSpacing: 1.5, color: t.gray500 },
})

const NotificationTypesList = () => {
  const insets = useSafeAreaInsets()
  const router = useRouter()
  const toast = useToast()
  const styles = useStyles(makeStyles)
  const { can } = useAuth()
  const [data, setData] = useState(null)
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState(null)
  const [selected, setSelected] = useState(null)
  const [eventMenu, setEventMenu] = useState(null)
  const searchRef = useRef('')
  const mounted = useRef(false)

  usePageAction('Listar Eventos')

  // `mode`: 'load' (primera carga: el error se muestra en pantalla), 'silent' (búsqueda o al volver) o 'refresh' (tirar
  // hacia abajo); en estos dos últimos un error se avisa con un toast y se conserva lo que ya estaba en pantalla
  const load = useCallback(
    async (mode = 'load') => {
      if (mode === 'refresh') setRefreshing(true)
      try {
        const response = await NotificationTypesService.all({ search: searchRef.current || undefined })
        setData(response.data)
        setError(null)
      } catch (failure) {
        setError(failure)
        if (mode !== 'load') toast.error(failure?.error?.message ?? failure?.message ?? 'No se pudieron cargar los eventos')
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    [toast],
  )

  // Primera carga y búsqueda en el servidor, como la web (al escribir)
  useEffect(() => {
    searchRef.current = search
    const first = !mounted.current
    mounted.current = true
    load(first ? 'load' : 'silent')
  }, [search, load])

  // Al volver de crear o configurar una alerta, se refresca la lista
  const firstFocus = useRef(true)
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false
        return
      }
      load('silent')
    }, [load]),
  )

  const groups = groupAlerts(data)
  const total = groups.reduce((sum, group) => sum + group.alerts.length, 0)

  const actionsFor = ({ alert }) => [
    {
      icon: 'edit-2',
      label: 'Configurar',
      disabled: !can(`${PERM}find`) || !can(`${PERM}update`),
      onPress: () => open(router, '/notification_types/settings', { id: alert.id }),
    },
    {
      icon: 'clock',
      label: 'Ver historial de cambios',
      disabled: !alert.has_audits || !can(`${PERM}audit`),
      onPress: () => open(router, '/audit_timeline', { path: '/notification_types', permission: `${PERM}audit`, id: alert.id, title: alert.name }),
    },
  ]

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: 130 + NAV_SPACE + navInsetOf(insets) }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load('refresh')} />}
      >
        <SearchInput
          placeholder="Buscar evento o alerta..."
          onSearch={(text) => {
            setLoading(true)
            setSearch(text)
          }}
        />

        {!loading && !error ? <Text style={styles.count}>{total > 0 ? `${total} ${total === 1 ? 'alerta' : 'alertas'} en ${groups.length} ${groups.length === 1 ? 'evento' : 'eventos'}` : 'Sin registros'}</Text> : null}

        {loading ? (
          <View style={styles.center}>
            <Spinner screen>
              <Text style={styles.centerText}>CARGANDO DATOS...</Text>
            </Spinner>
          </View>
        ) : error && !data ? (
          <ErrorState error={error} onRetry={() => {
              setLoading(true)
              load('load')
            }} />
        ) : groups.length === 0 ? (
          <EmptyState title="No hay datos para mostrar" text="Prueba con otra búsqueda." />
        ) : (
          groups.map(({ event, alerts }, index) => (
            <Reveal key={event.id} index={index}>
              <View style={styles.event}>
                <PressableScale scaleTo={0.99} style={styles.eventHead} disabled={!can(`${PERM}store`)} onPress={() => setEventMenu(event)} accessibilityRole="button" accessibilityLabel={`Opciones de ${event.settings.label}`}>
                  <Text style={styles.eventName}>{event.settings.label}</Text>
                  {can(`${PERM}store`) ? <MoreDots /> : null}
                </PressableScale>
                {alerts.map((alert) => {
                  const color = colorOf(alert.settings.color)
                  return (
                    <PressableScale key={alert.id} scaleTo={0.98} style={styles.alert} onPress={() => setSelected({ event, alert })} accessibilityRole="button">
                      <View style={[styles.tile, { backgroundColor: `${color}22` }]}>
                        <NavIcon name={alert.settings.icon || 'FaBell'} size={18} color={color} />
                      </View>
                      <View style={styles.body}>
                        <Text style={styles.name} numberOfLines={2}>
                          {alert.name}
                        </Text>
                        <Text style={styles.condition} numberOfLines={2}>
                          {conditionText(event, alert)}
                        </Text>
                      </View>
                      <MoreDots />
                    </PressableScale>
                  )
                })}
              </View>
            </Reveal>
          ))
        )}
      </ScrollView>

      <ActionSheet
        visible={!!eventMenu}
        onClose={() => setEventMenu(null)}
        title={eventMenu?.settings.label ?? ''}
        subtitle="Opciones del evento"
        actions={eventMenu ? [{ icon: 'plus', label: 'Nueva alerta', onPress: () => open(router, '/notification_types/create', { eventKey: eventMenu.settings.key }) }] : []}
      />

      <ActionSheet visible={!!selected} onClose={() => setSelected(null)} title={selected?.alert.name ?? ''} subtitle={selected?.event.settings.label ?? ''} actions={selected ? actionsFor(selected) : []} />
    </View>
  )
}

export default NotificationTypesList
