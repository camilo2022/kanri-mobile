import { useEffect } from 'react'
import { ActivityIndicator, FlatList, RefreshControl, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import Feather from '@expo/vector-icons/Feather'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useStyles, useTheme } from '../../../theme/ThemeContext'
import { font } from '../../../theme/fonts'
import { navInsetOf } from '../../../theme/layout'
import { useNotifications } from '../../../context/NotificationsContext'
import { useToast } from '../../../context/ToastContext'
import EmptyState from '../../../components/EmptyState'
import ListRow from '../../../components/ListRow'
import NavIcon from '../../../components/NavIcon'
import PressableScale from '../../../components/PressableScale'
import TabHeader from '../../../components/TabHeader'
import { ensureNotificationPermission } from '../../../utils/notificationAlerts'
import { plainText, timeAgo } from '../../../utils/notificationText'
import { resolveTarget } from '../../../utils/notificationTarget'

/**
 * Notificaciones del usuario (la campana de la web): una tarjeta por aviso, con el ícono y el color de su tipo, el
 * título, la vista previa del mensaje y hace cuánto llegó; un punto marca las no leídas. Tocar una la marca como leída y
 * abre la ficha técnica u orden de producción a la que se refiere. "Marcar todas" las lee de una vez. El numerito de la
 * campana del menú sale del mismo contador.
 */
const makeStyles = (t) => ({
  screen: { flex: 1, backgroundColor: t.bg },
  actions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 8 },
  count: { fontFamily: font.inter, fontSize: 13, color: t.textMuted },
  markAll: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingHorizontal: 10 },
  markAllText: { fontFamily: font.poppinsSemi, fontSize: 13, color: t.blue },
  disabled: { opacity: 0.4 },
  badge: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: t.blue },
  time: { fontFamily: font.inter, fontSize: 11, color: t.gray500, marginTop: 2 },
  unreadTitle: { color: t.textEmphasis },
  error: { fontFamily: font.inter, fontSize: 13, color: t.danger, paddingHorizontal: 16, paddingBottom: 8 },
  footer: { paddingVertical: 16 },
})

const Notifications = () => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const router = useRouter()
  const toast = useToast()
  const insets = useSafeAreaInsets()
  const { items, unread, loading, loadingMore, error, hasMore, refresh, loadMore, markAsRead, markAllAsRead } = useNotifications()

  // El permiso para avisar con la app fuera se pide al entrar aquí, no al abrir la app
  useEffect(() => {
    ensureNotificationPermission()
  }, [])

  const openItem = async (notification) => {
    markAsRead(notification)
    if (!notification.model_id) return
    const opened = await resolveTarget(router, notification)
    if (!opened) toast.info('No se pudo abrir el registro de esta notificación')
  }

  const renderItem = ({ item }) => {
    const settings = item.notification_type?.settings ?? {}
    const unreadItem = !item.read_at
    const color = /^#[0-9a-f]{6}$/i.test(settings.color ?? '') ? settings.color : theme.blue
    return (
      <ListRow
        left={
          <View style={[styles.badge, { backgroundColor: `${color}22` }]}>
            <NavIcon name={settings.icon || 'FaBell'} size={20} color={color} />
          </View>
        }
        title={item.title}
        subtitle={plainText(item.message)}
        onPress={() => openItem(item)}
        right={unreadItem ? <View style={styles.dot} /> : null}
        chevron={false}
        style={!unreadItem && { opacity: 0.72 }}
      >
        <Text style={styles.time}>{timeAgo(item.sent_at ?? item.created_at)}</Text>
      </ListRow>
    )
  }

  return (
    <View style={styles.screen}>
      <TabHeader title="Notificaciones" subtitle="Tus avisos del sistema" />
      <View style={styles.actions}>
        <Text style={styles.count}>{unread > 0 ? `${unread} sin leer` : 'Todo al día'}</Text>
        <PressableScale scaleTo={0.96} disabled={unread === 0} onPress={markAllAsRead} style={[styles.markAll, unread === 0 && styles.disabled]} accessibilityRole="button">
          <Feather name="check-circle" size={16} color={theme.blue} />
          <Text style={styles.markAllText}>Marcar todas</Text>
        </PressableScale>
      </View>
      {error && items.length === 0 ? <Text style={styles.error}>{error}</Text> : null}
      <FlatList
        data={items}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderItem}
        ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: navInsetOf(insets) + 110, flexGrow: 1 }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={refresh} tintColor={theme.blue} />}
        onEndReached={() => hasMore && loadMore()}
        onEndReachedThreshold={0.4}
        ListEmptyComponent={loading ? null : <EmptyState icon="bell" title="Sin notificaciones" text="Cuando haya novedades en tus fichas técnicas y órdenes de producción, las verás aquí." />}
        ListFooterComponent={loadingMore ? <ActivityIndicator style={styles.footer} color={theme.blue} /> : null}
      />
    </View>
  )
}

export default Notifications
