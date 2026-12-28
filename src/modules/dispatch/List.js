import { useCallback, useRef } from 'react'
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import Feather from '@expo/vector-icons/Feather'
import EmptyState from '../../components/EmptyState'
import ErrorState from '../../components/ErrorState'
import FilterCard from '../../components/FilterCard'
import FilterChips from '../../components/FilterChips'
import HeadquarterBar from '../../components/HeadquarterBar'
import Pagination from '../../components/Pagination'
import PressableScale from '../../components/PressableScale'
import Reveal from '../../components/Reveal'
import SearchInput from '../../components/SearchInput'
import Spinner from '../../components/Spinner'
import StatusPill from '../../components/StatusPill'
import { DateField } from '../../components/forms'
import { useAuth } from '../../context/AuthContext'
import { usePageAction } from '../../context/ChromeContext'
import { useToast } from '../../context/ToastContext'
import useCrudList from '../../hooks/useCrudList'
import useHeadquarter from '../../hooks/useHeadquarter'
import { open } from '../../navigation/params'
import DispatchOrdersService from '../../services/dispatchOrders.service'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { NAV_SPACE, cardShadow, radius, size } from '../../theme/layout'
import { errorReason } from '../../utils/errorReason'
import { formatDateTime } from '../visits/visit'
import { STATUSES, STATUS_TONES, branchName, userName } from './dispatch'

/** Órdenes de despacho de la sede en uso; al tocar una se abre su ficha. Al cambiar de sede se vuelve a pedir todo. */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 32 + NAV_SPACE, gap: 12 },
  countRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  count: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  sort: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: size.touch, paddingHorizontal: 12 },
  sortText: { fontFamily: font.poppinsSemi, fontSize: 12, color: t.navyText },
  center: { alignItems: 'center', paddingVertical: 48 },
  centerText: { fontFamily: font.montserratBold, fontSize: 11, letterSpacing: 1.5, color: t.gray500 },
  card: { backgroundColor: t.surface, borderRadius: radius.card, padding: 14, gap: 5, ...cardShadow },
  off: { opacity: 0.6 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  consecutive: { flex: 1, fontFamily: font.montserratBold, fontSize: 16, color: t.textEmphasis },
  company: { fontFamily: font.interSemi, fontSize: 14, color: t.textEmphasis },
  text: { fontFamily: font.inter, fontSize: 13, lineHeight: 18, color: t.textMuted },
})

const STATUS_OPTIONS = [{ value: null, label: 'Todas' }, ...STATUSES.map((status) => ({ value: status, label: status }))]
const toDate = (value) => (value ? new Date(`${value}T12:00:00`) : undefined)

// El motivo de un 422 llega en `errors`; las órdenes no manejan registros inactivos
const fetcher = ({ with_trashed: _, ...params }) =>
  DispatchOrdersService.all(params).catch((error) => {
    throw { error: { message: errorReason(error, 'No se pudieron cargar las órdenes de despacho') } }
  })

const OrderCard = ({ order, onPress }) => {
  const styles = useStyles(makeStyles)
  const company = order.branch?.company?.name
  return (
    <PressableScale scaleTo={0.975} style={[styles.card, order.status === 'Cancelado' && styles.off]} onPress={onPress} accessibilityRole="button">
      <View style={styles.head}>
        <Text style={styles.consecutive}>{order.consecutive}</Text>
        <StatusPill label={order.status} tone={STATUS_TONES[order.status]} />
      </View>
      {company ? (
        <Text style={styles.company} numberOfLines={2}>
          {company}
        </Text>
      ) : null}
      <Text style={styles.text} numberOfLines={2}>{`Sucursal: ${branchName(order.branch)}`}</Text>
      <Text style={styles.text}>{`${order.details_count} ${order.details_count === 1 ? 'referencia' : 'referencias'} · ${formatDateTime(order.created_at)}`}</Text>
      {userName(order.created_by) ? <Text style={styles.text}>{`Filtró: ${userName(order.created_by)}`}</Text> : null}
      {order.guide ? <Text style={styles.text}>{`Guía: ${order.guide}`}</Text> : null}
    </PressableScale>
  )
}

const Orders = ({ headquarterId }) => {
  const router = useRouter()
  const toast = useToast()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const { can } = useAuth()
  const list = useCrudList(fetcher, 'dispatch_orders', undefined, { headquarter_id: headquarterId, status: null, from: null, to: null, column: 'created_at', dir: 'desc' })
  const { params, rows, pagination, loading } = list

  // Al volver de la ficha se refresca: pudo cambiar de estado
  const firstFocus = useRef(true)
  const { reload } = list
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) firstFocus.current = false
      else reload()
    }, [reload]),
  )

  const show = (order) => {
    if (can('dispatch_orders.find')) open(router, '/dispatch_orders/show', { id: order.id })
    else toast.warning('No tienes permiso para ver el detalle de la orden')
  }

  return (
    <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={list.refreshing} onRefresh={list.refresh} />}>
      <SearchInput placeholder="Buscar orden, razón social o sucursal..." onSearch={list.setSearch} />
      <FilterChips options={STATUS_OPTIONS} value={params.status} onChange={(status) => list.setFilter({ status })} />
      <FilterCard active={[params.from, params.to].filter(Boolean).length}>
        <DateField label="Desde" value={params.from} onChange={(from) => list.setFilter({ from: from || null })} maximumDate={toDate(params.to)} />
        <DateField label="Hasta" value={params.to} onChange={(to) => list.setFilter({ to: to || null })} minimumDate={toDate(params.from)} />
      </FilterCard>

      {!loading && !(list.error && rows.length === 0) ? (
        <View style={styles.countRow}>
          <Text style={styles.count}>
            {pagination.total} {pagination.total === 1 ? 'orden' : 'órdenes'}
          </Text>
          <Pressable style={styles.sort} onPress={() => list.setSort('created_at', params.dir === 'asc' ? 'desc' : 'asc')} accessibilityRole="button" accessibilityLabel="Cambiar el orden por fecha">
            <Feather name={params.dir === 'asc' ? 'arrow-up' : 'arrow-down'} size={14} color={theme.navyText} />
            <Text style={styles.sortText}>{params.dir === 'asc' ? 'Más antiguas primero' : 'Más recientes primero'}</Text>
          </Pressable>
        </View>
      ) : null}

      {loading ? (
        <View style={styles.center}>
          <Spinner screen>
            <Text style={styles.centerText}>CARGANDO DATOS...</Text>
          </Spinner>
        </View>
      ) : list.error && rows.length === 0 ? (
        <ErrorState error={list.error} onRetry={list.reload} />
      ) : rows.length === 0 ? (
        <EmptyState icon="truck" title="No hay órdenes de despacho" text="Prueba con otra búsqueda o cambia los filtros." />
      ) : (
        rows.map((order, index) => (
          <Reveal key={order.id} index={index}>
            <OrderCard order={order} onPress={() => show(order)} />
          </Reveal>
        ))
      )}

      <Pagination current={pagination.current_page} last={pagination.total_pages} perPage={params.per_page} total={pagination.total} onPage={list.setPage} onPerPage={list.setPerPage} />
    </ScrollView>
  )
}

const DispatchOrdersList = () => {
  const { headquarters, headquarter_id, loading } = useHeadquarter()

  usePageAction('Listar Órdenes de Despacho')

  return (
    <View style={{ flex: 1 }}>
      <HeadquarterBar style={{ marginHorizontal: 12, marginBottom: 12 }} />
      {!headquarters.length ? (
        <EmptyState icon="map-pin" tint="amber" title="No tienes sedes asignadas" text="Las órdenes de despacho se consultan por sede: pide que te den acceso a la tuya." />
      ) : loading || !headquarter_id ? (
        <View style={{ alignItems: 'center', paddingVertical: 48 }}>
          <Spinner screen />
        </View>
      ) : (
        <Orders key={headquarter_id} headquarterId={headquarter_id} />
      )}
    </View>
  )
}

export default DispatchOrdersList
