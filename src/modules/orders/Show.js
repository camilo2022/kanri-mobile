import { useCallback, useState } from 'react'
import { FlatList, RefreshControl, ScrollView, Text, View } from 'react-native'
import { useFocusEffect } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import ActionSheet from '../../components/ActionSheet'
import Button from '../../components/Button'
import ErrorState from '../../components/ErrorState'
import InfoLine from '../../components/InfoLine'
import PageCard from '../../components/PageCard'
import SizeTable from '../../components/SizeTable'
import Spinner from '../../components/Spinner'
import StatusPill from '../../components/StatusPill'
import { useAuth } from '../../context/AuthContext'
import { usePageAction } from '../../context/ChromeContext'
import { useToast } from '../../context/ToastContext'
import useOpenPdf from '../../hooks/useOpenPdf'
import OrdersService from '../../services/orders.service'
import { useStyles } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { NAV_SPACE, navInsetOf } from '../../theme/layout'
import { errorReason } from '../../utils/errorReason'
import { nameWithCode } from '../../utils/nameWithCode'
import { personName } from '../../utils/personName'
import useReferences from '../inventories/useReferences'
import useWarehouses from '../inventories/useWarehouses'
import { formatDateTime } from '../visits/visit'
import DetailCard from './DetailCard'
import DetailSheet from './DetailSheet'
import useOrderFlow from './useOrderFlow'
import { STATUS_TONES, branchName, canOrder, dispatchText, isDetailEditable, isEditable, plural, sizesOf, sum, toQuantities, totalsOf, usedSizes } from './order'

/**
 * Ficha de un pedido: en qué va, lo que se puede hacer con él y sus referencias por talla. Tocar una referencia abre sus
 * acciones.
 *
 * @param {string|number} id
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingTop: 4, gap: 12 },
  center: { alignItems: 'center', paddingVertical: 48 },
  centerText: { fontFamily: font.montserratBold, fontSize: 11, letterSpacing: 1.5, color: t.gray500 },
  code: { fontFamily: font.montserratBold, fontSize: 20, color: t.textEmphasis },
  company: { fontFamily: font.interSemi, fontSize: 15, color: t.textEmphasis, marginTop: 4 },
  text: { fontFamily: font.inter, fontSize: 13, lineHeight: 19, color: t.textMuted, marginTop: 2 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  table: { marginTop: 14 },
  actions: { gap: 10 },
  row: { flexDirection: 'row', gap: 10 },
  title: { fontFamily: font.montserratBold, fontSize: 17, color: t.textEmphasis },
})

const card = { marginBottom: 0 }

const userName = (user) => personName(user?.employee?.person) || user?.username

const OrderShow = ({ id }) => {
  const styles = useStyles(makeStyles)
  const insets = useSafeAreaInsets()
  const toast = useToast()
  const session = useAuth()
  const openPdf = useOpenPdf()
  const [order, setOrder] = useState(null)
  const [error, setError] = useState(null)
  const [refreshing, setRefreshing] = useState(false)
  const [menu, setMenu] = useState(false)
  const [selected, setSelected] = useState(null) // la referencia cuyas acciones se muestran
  const [asked, setAsked] = useState(null) // { detail } abre la hoja de cantidades: con una referencia o vacía para agregar
  const [warehouseId, setWarehouseId] = useState(null)
  const warehouses = useWarehouses(order?.headquarter_id)
  const references = useReferences()

  usePageAction('Detalle del pedido')

  const load = useCallback(
    () =>
      OrdersService.find(id)
        .then((response) => {
          setOrder(response.data?.order ?? null)
          setError(null)
        })
        .catch((failure) => setError(errorReason(failure, 'No se pudo cargar el pedido')))
        .finally(() => setRefreshing(false)),
    [id],
  )

  useFocusEffect(
    useCallback(() => {
      load()
    }, [load]),
  )

  const flow = useOrderFlow((updated) => (updated ? setOrder(updated) : load()))

  const bottom = { paddingBottom: 24 + NAV_SPACE + navInsetOf(insets) }

  if (!order) {
    return (
      <ScrollView contentContainerStyle={[styles.scroll, bottom]}>
        {error ? (
          <ErrorState error={error} onRetry={load} />
        ) : (
          <View style={styles.center}>
            <Spinner screen>
              <Text style={styles.centerText}>CARGANDO DATOS...</Text>
            </Spinner>
          </View>
        )}
      </ScrollView>
    )
  }

  const { details } = order
  const items = details.map(sizesOf)
  const units = items.reduce((total, item) => total + sum(item.quantities), 0)
  const summary = `${plural(details.length, 'referencia', 'referencias')} · ${plural(units, 'unidad', 'unidades')}`
  const canAdd = isEditable(order) && canOrder(session, 'details.store', order)
  const canChange = (detail) => isDetailEditable(order, detail) && canOrder(session, 'details.update', order)
  const warehouseOf = (detail) => nameWithCode(detail.warehouse)

  const actions = flow.actionsOf(order)
  const main = actions.filter((action) => action.main)
  const others = actions.filter((action) => !action.main)

  const detailActions = (detail) => [
    ...(canChange(detail)
      ? [
          {
            icon: 'edit-3',
            label: 'Cambiar cantidades',
            onPress: () => {
              const { quantities } = sizesOf(detail)
              setAsked({ detail: { id: detail.id, product_id: detail.product_id, code: detail.product?.code, warehouse_id: detail.warehouse_id, quantities, reserved: detail.status === 'Aprobado' ? quantities : null } })
            },
          },
        ]
      : []),
    ...flow.movesOf(order, detail),
  ]

  const saveDetail = async (next) => {
    const quantities = toQuantities(next)
    if (asked.detail) {
      await OrdersService.updateDetail(asked.detail.id, { quantities })
      toast.success('Referencia actualizada')
      setAsked(null)
    } else {
      await OrdersService.storeDetail({ order_id: order.id, product_id: next.product_id, warehouse_id: next.warehouse_id, quantities })
      setWarehouseId(next.warehouse_id)
    }
    load()
  }

  const header = (
    <View style={{ gap: 12 }}>
      <PageCard style={card}>
        <Text style={styles.code} selectable>
          {order.consecutive}
        </Text>
        <Text style={styles.company}>{order.branch?.company?.name}</Text>
        <Text style={styles.text}>{branchName(order.branch)}</Text>
        <View style={styles.pills}>
          <StatusPill label={`Vendedor: ${order.status_seller}`} tone={STATUS_TONES[order.status_seller]} size="md" />
          <StatusPill label={`Cartera: ${order.status_managed}`} tone={STATUS_TONES[order.status_managed]} size="md" />
        </View>
        {units ? (
          <View style={styles.table}>
            <SizeTable sizes={usedSizes(items)} rows={[{ key: 'total', label: 'TOTAL', values: totalsOf(items), strong: true }]} labelWidth={72} />
          </View>
        ) : null}
      </PageCard>

      <View style={styles.actions}>
        {main.map((action) => (
          <Button key={action.label} variant="save" icon={action.icon} title={action.label} onPress={action.onPress} />
        ))}
        <View style={styles.row}>
          <Button variant="light" icon="file-text" title="Ver PDF" style={{ flex: 1 }} onPress={() => openPdf(order.pdf_url)} />
          {others.length ? <Button variant="light" icon="more-horizontal" title="Más acciones" style={{ flex: 1 }} onPress={() => setMenu(true)} /> : null}
        </View>
      </View>

      <PageCard title="Datos del pedido" style={card}>
        <InfoLine first icon="truck" label="Despacho" value={dispatchText(order)} />
        <InfoLine icon="user" label="Vendedor" value={userName(order.creator)} />
        <InfoLine icon="calendar" label="Creado" value={formatDateTime(order.created_at)} />
        {order.observation_seller ? <InfoLine icon="message-square" label="Observación del vendedor" value={order.observation_seller} /> : null}
        {order.status_managed === 'Pendiente' ? null : (
          <InfoLine icon="credit-card" label={`Cartera: ${order.status_managed}`} value={[userName(order.status_managed_by), formatDateTime(order.status_managed_at)].filter(Boolean).join(' · ')} />
        )}
        {order.observation_managed ? <InfoLine icon="message-square" label="Observación de cartera" value={order.observation_managed} /> : null}
      </PageCard>

      <Text style={styles.title}>{summary}</Text>
      {canAdd ? <Button variant="add" icon="plus" title="Agregar referencia" onPress={() => setAsked({})} disabled={warehouses.loading || !warehouses.options.length} /> : null}
    </View>
  )

  return (
    <View style={{ flex: 1 }}>
      <FlatList
        data={details}
        keyExtractor={(detail) => String(detail.id)}
        ListHeaderComponent={header}
        contentContainerStyle={[styles.scroll, bottom]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true)
              load()
            }}
          />
        }
        renderItem={({ item: detail, index }) => (
          <DetailCard code={detail.product?.code} warehouse={warehouseOf(detail)} status={detail.status} item={items[index]} onPress={detailActions(detail).length ? () => setSelected(detail) : undefined} />
        )}
      />

      <ActionSheet visible={menu} onClose={() => setMenu(false)} title={order.consecutive} subtitle={order.branch?.company?.name} actions={others} />
      <ActionSheet
        visible={!!selected}
        onClose={() => setSelected(null)}
        title={selected?.product?.code ?? ''}
        subtitle={selected ? [selected.status, warehouseOf(selected)].filter(Boolean).join(' · ') : undefined}
        actions={selected ? detailActions(selected) : []}
      />
      {flow.sheet}
      {asked ? (
        <DetailSheet
          headquarterId={order.headquarter_id}
          warehouses={warehouses}
          references={references}
          detail={asked.detail}
          warehouseId={warehouseId}
          taken={details.map((detail) => detail.product_id)}
          summary={asked.detail ? undefined : `El pedido ${order.consecutive} lleva ${summary}.`}
          onSubmit={saveDetail}
          onClose={() => setAsked(null)}
        />
      ) : null}
    </View>
  )
}

export default OrderShow
