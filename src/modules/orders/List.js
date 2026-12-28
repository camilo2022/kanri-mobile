import { useCallback, useRef } from 'react'
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import Feather from '@expo/vector-icons/Feather'
import EmptyState from '../../components/EmptyState'
import ErrorState from '../../components/ErrorState'
import Fab from '../../components/Fab'
import FilterCard from '../../components/FilterCard'
import FilterChips from '../../components/FilterChips'
import HeadquarterBar from '../../components/HeadquarterBar'
import Pagination from '../../components/Pagination'
import Reveal from '../../components/Reveal'
import SearchInput from '../../components/SearchInput'
import Spinner from '../../components/Spinner'
import { DateField, SelectField } from '../../components/forms'
import { useAuth } from '../../context/AuthContext'
import { usePageAction } from '../../context/ChromeContext'
import useCrudList from '../../hooks/useCrudList'
import useHeadquarter from '../../hooks/useHeadquarter'
import { open } from '../../navigation/params'
import OrdersService from '../../services/orders.service'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { NAV_SPACE, radius, size } from '../../theme/layout'
import { errorReason } from '../../utils/errorReason'
import OrderCard from './OrderCard'
import { MANAGED_STATUSES, SELLER_STATUSES, canSeeOrders, plural, toOptions } from './order'

/** Pedidos de la sede en uso: cada quien ve los suyos, los aprobados por el vendedor o todos, según sus permisos. */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 110 + NAV_SPACE, gap: 12 },
  countRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  count: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  sort: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: size.touch, paddingHorizontal: 12, borderRadius: radius.button },
  sortText: { fontFamily: font.poppinsSemi, fontSize: 12, color: t.navyText },
  center: { alignItems: 'center', paddingVertical: 48 },
  centerText: { fontFamily: font.montserratBold, fontSize: 11, letterSpacing: 1.5, color: t.gray500 },
})

const SELLER_CHIPS = [{ value: null, label: 'Todos' }, ...toOptions(SELLER_STATUSES)]

const dateOf = (value) => (value ? new Date(`${value}T12:00:00`) : undefined)

const Orders = ({ headquarterId }) => {
  const router = useRouter()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const { can } = useAuth()
  // Los pedidos no tienen inactivos: `with_trashed` no se envía. El motivo de un 422 (las fechas) llega en `errors`
  const fetcher = ({ with_trashed: _, ...params }) =>
    OrdersService.all({ ...params, headquarter_id: headquarterId }).catch((error) => {
      throw { error: { message: errorReason(error, 'No se pudieron cargar los pedidos') } }
    })
  const list = useCrudList(fetcher, 'orders', undefined, { column: 'created_at', dir: 'desc', status_seller: null, status_managed: null, from: null, to: null })
  const { params, rows, pagination, loading } = list
  const filtered = [params.status_managed, params.from, params.to].filter(Boolean).length

  // Al volver de crear, editar o ver un pedido, se refresca
  const firstFocus = useRef(true)
  const listReload = list.reload
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) firstFocus.current = false
      else listReload()
    }, [listReload]),
  )

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={list.refreshing} onRefresh={list.refresh} />}
      >
        <SearchInput placeholder="Buscar pedido, razón social o sucursal..." onSearch={list.setSearch} />
        <FilterChips options={SELLER_CHIPS} value={params.status_seller} onChange={(status_seller) => list.setFilter({ status_seller })} />
        <FilterCard active={filtered}>
          <SelectField icon="credit-card" label="Estado de cartera" options={toOptions(MANAGED_STATUSES)} value={params.status_managed} onChange={(status_managed) => list.setFilter({ status_managed })} placeholder="Todos" clearable />
          <DateField label="Desde" value={params.from} maximumDate={dateOf(params.to)} onChange={(from) => list.setFilter({ from: from || null })} />
          <DateField label="Hasta" value={params.to} minimumDate={dateOf(params.from)} onChange={(to) => list.setFilter({ to: to || null })} />
        </FilterCard>

        {!loading && !(list.error && rows.length === 0) ? (
          <View style={styles.countRow}>
            <Text style={styles.count}>{plural(pagination.total, 'pedido', 'pedidos')}</Text>
            <Pressable style={styles.sort} onPress={() => list.setSort('created_at', params.dir === 'asc' ? 'desc' : 'asc')} accessibilityRole="button" accessibilityLabel="Cambiar el orden por fecha">
              <Feather name={params.dir === 'asc' ? 'arrow-up' : 'arrow-down'} size={14} color={theme.navyText} />
              <Text style={styles.sortText}>{params.dir === 'asc' ? 'Más antiguos primero' : 'Más recientes primero'}</Text>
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
          <EmptyState icon="shopping-bag" title="No hay pedidos" text={params.search || params.status_seller || filtered ? 'Ninguno coincide con la búsqueda y los filtros.' : 'Aquí aparecen los pedidos de la sede.'} />
        ) : (
          rows.map((order, index) => (
            <Reveal key={order.id} index={index}>
              <OrderCard order={order} onPress={() => open(router, '/orders/show', { id: order.id })} />
            </Reveal>
          ))
        )}

        <Pagination current={pagination.current_page} last={pagination.total_pages} perPage={params.per_page} total={pagination.total} onPage={list.setPage} onPerPage={list.setPerPage} />
      </ScrollView>

      {can('orders.store') ? <Fab label="Crear pedido" onPress={() => open(router, '/orders/create')} /> : null}
    </View>
  )
}

const OrdersList = () => {
  const session = useAuth()
  const { headquarters, headquarter_id, loading } = useHeadquarter()

  usePageAction('Listar Pedidos')

  if (!canSeeOrders(session)) return <EmptyState icon="lock" tint="amber" title="Sin permiso" text="Necesitas permiso para ver los pedidos." />
  if (!headquarters.length) return <EmptyState icon="map-pin" tint="amber" title="No tienes sedes asignadas" text="Los pedidos se consultan por sede: pide que te den acceso a la tuya." />

  return (
    <View style={{ flex: 1 }}>
      <HeadquarterBar style={{ marginHorizontal: 12, marginBottom: 12 }} />
      {loading ? null : <Orders key={headquarter_id} headquarterId={headquarter_id} />}
    </View>
  )
}

export default OrdersList
