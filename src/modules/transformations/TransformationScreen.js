import { useEffect, useState } from 'react'
import { RefreshControl, ScrollView, Text, View } from 'react-native'
import Spinner from '../../components/Spinner'
import { useRouter } from 'expo-router'
import { open, useRouteParams } from '../../navigation/params'
import Feather from '@expo/vector-icons/Feather'
import { useAuth } from '../../context/AuthContext'
import { usePageAction } from '../../context/ChromeContext'
import { useToast } from '../../context/ToastContext'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius, NAV_SPACE } from '../../theme/layout'
import Button from '../../components/Button'
import InfoLine from '../../components/InfoLine'
import PageCard from '../../components/PageCard'
import StatusPill from '../../components/StatusPill'
import ProductionOrdersService from '../../services/productionOrders.service'
import TransformationsService from '../../services/transformations.service'
import { DESTINATIONS, curveTotal, curveDetail, dateTimeOf, referenceOf, statusTone } from '../productionOrders/productionOrderModel'
import { originIdsOf, transformationRows } from './transformationModel'

/**
 * Transformaciones de una orden de producción (/products/orders/transformation). Etapa 1: solo consulta.
 * Muestra la orden de origen de la que viene esta orden (origen → destino), su estado y la curva de cada destino
 * comparada talla por talla. La web usa una tabla ancha; aquí cada talla es una tarjeta, sin desplazamiento horizontal.
 *
 * Las cantidades del origen son su curva actual: el backend ya descontó de ella lo que se reasignó.
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 40 + NAV_SPACE },
  hero: { backgroundColor: t.surface, borderRadius: radius.card, padding: 16, gap: 6, marginBottom: 16, ...cardShadow },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  heroId: { flex: 1, fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  heroReference: { fontFamily: font.montserratBold, fontSize: 19, color: t.textEmphasis },
  heroText: { fontFamily: font.inter, fontSize: 13, color: t.gray600 },
  flow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  flowBox: { flex: 1, borderRadius: 12, backgroundColor: t.tertiaryBg, paddingVertical: 8, paddingHorizontal: 10 },
  flowLabel: { fontFamily: font.interBold, fontSize: 9, letterSpacing: 0.6, color: t.gray500 },
  flowValue: { fontFamily: font.montserratBold, fontSize: 14, color: t.textEmphasis, marginTop: 2 },
  destination: { paddingTop: 14, marginTop: 14, borderTopWidth: 1, borderTopColor: t.border },
  destinationHead: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 10 },
  destinationName: { flex: 1, fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
  destinationTotals: { fontFamily: font.interSemi, fontSize: 12, color: t.gray600 },
  sizes: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  size: { width: '48%', flexGrow: 1, borderRadius: 14, borderWidth: 1, borderColor: t.border, padding: 12, gap: 4 },
  sizeName: { fontFamily: font.montserratBold, fontSize: 16, color: t.textEmphasis },
  sizeRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  sizeLabel: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  sizeValue: { fontFamily: font.montserratBold, fontSize: 16, color: t.blueAccent },
  sizeValueDest: { fontFamily: font.montserratBold, fontSize: 16, color: t.textEmphasis },
  note: { fontFamily: font.inter, fontSize: 13, color: t.gray600, lineHeight: 19 },
  noteSmall: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, lineHeight: 17, marginBottom: 4 },
  center: { alignItems: 'center', paddingVertical: 48, gap: 12, paddingHorizontal: 24 },
  centerText: { fontFamily: font.montserratBold, fontSize: 11, letterSpacing: 1.5, color: t.gray500 },
  emptyText: { fontFamily: font.inter, fontSize: 13, color: t.textMuted, textAlign: 'center' },
})

// Un destino de una orden de origen: total origen → destino y una tarjeta por talla
const DestinationBlock = ({ row, first }) => {
  const styles = useStyles(makeStyles)
  return (
    <View style={first ? null : styles.destination}>
      <View style={styles.destinationHead}>
        <Text style={styles.destinationName}>{row.label}</Text>
        <Text style={styles.destinationTotals}>
          {row.originTotal} → {row.destinationTotal}
        </Text>
      </View>
      <View style={styles.sizes}>
        {row.sizes.map((size) => (
          <View key={size.id} style={styles.size}>
            <Text style={styles.sizeName}>{size.name}</Text>
            <View style={styles.sizeRow}>
              <Text style={styles.sizeLabel}>Origen</Text>
              <Text style={styles.sizeValue}>{size.origin}</Text>
            </View>
            <View style={styles.sizeRow}>
              <Text style={styles.sizeLabel}>Destino</Text>
              <Text style={styles.sizeValueDest}>{size.destination}</Text>
            </View>
          </View>
        ))}
      </View>
    </View>
  )
}

// Tarjeta de una orden de origen: sus datos, su estado y sus curvas contra esta orden
const OriginCard = ({ item, destinationOrder }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  if (item.error || !item.order) {
    return (
      <PageCard title={`Orden #${item.id}`}>
        <Text style={styles.note}>No se pudo cargar esta orden de origen. {item.error ?? ''}</Text>
      </PageCard>
    )
  }

  const origin = item.order
  const rows = transformationRows(origin, destinationOrder)
  const originTotal = DESTINATIONS.reduce((total, code) => total + curveTotal(curveDetail(origin, code)), 0)

  return (
    <PageCard title="Orden de origen">
      <View style={styles.flow}>
        <View style={styles.flowBox}>
          <Text style={styles.flowLabel}>ORIGEN</Text>
          <Text style={styles.flowValue} numberOfLines={1}>
            {origin.consecutive || `#${origin.id}`}
          </Text>
        </View>
        <Feather name="arrow-right" size={18} color={theme.gray500} />
        <View style={styles.flowBox}>
          <Text style={styles.flowLabel}>DESTINO</Text>
          <Text style={styles.flowValue} numberOfLines={1}>
            {destinationOrder.consecutive || `#${destinationOrder.id}`}
          </Text>
        </View>
      </View>

      <InfoLine first icon="hash" label="Código" value={origin.consecutive} />
      <InfoLine icon="layers" label="Lote" value={origin.cut} />
      <InfoLine icon="tag" label="Referencia" value={referenceOf(origin)} />
      <InfoLine icon="activity" label="Estado" value={origin.status} tone={statusTone(origin.status)} />
      <InfoLine icon="calendar" label="Creada" value={dateTimeOf(origin.created_at)} />
      <InfoLine icon="box" label="Curva total actual" value={originTotal} />

      {rows.length ? (
        <View style={{ marginTop: 8 }}>
          {rows.map((row, index) => (
            <DestinationBlock key={row.destination} row={row} first={index === 0} />
          ))}
        </View>
      ) : (
        <Text style={[styles.note, { marginTop: 10 }]}>Ninguna de las dos órdenes tiene curva en los destinos.</Text>
      )}
    </PageCard>
  )
}

const TransformationScreen = () => {
  const { id, orderId } = useRouteParams(['orderId'])
  const router = useRouter()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const toast = useToast()
  const { can } = useAuth()
  // Las dos lecturas (la orden y sus orígenes) usan el mismo permiso que la pantalla de detalle de la orden
  const allowed = can('technical_sheets.production_orders.find')
  const canCreate = can('technical_sheets.transformations.store')
  const [order, setOrder] = useState(null)
  const [origins, setOrigins] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  usePageAction('Transformaciones')

  const load = () => {
    if (!allowed) return Promise.resolve()
    return readTransformations()
  }

  const readTransformations = async () => {
    try {
      const response = await ProductionOrdersService.find(orderId)
      const current = response.data?.production_order ?? null
      setOrder(current)
      const ids = originIdsOf(current)
      setOrigins(ids.length ? await TransformationsService.findOrigins(ids) : [])
    } catch (error) {
      toast.error(error?.error?.message ?? error?.message ?? 'No se pudo cargar la orden')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderId, allowed])

  if (!allowed) {
    return (
      <View style={styles.center}>
        <Text style={styles.emptyText}>No tienes permiso para ver las transformaciones de esta orden.</Text>
      </View>
    )
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <Spinner screen>
          <Text style={styles.centerText}>CARGANDO DATOS...</Text>
        </Spinner>
      </View>
    )
  }

  if (!order) {
    return (
      <View style={styles.center}>
        <Feather name="alert-circle" size={40} color={theme.gray400} />
        <Text style={styles.emptyText}>No se encontró la orden de producción.</Text>
      </View>
    )
  }

  return (
    <ScrollView
      contentContainerStyle={styles.scroll}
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
    >
      <View style={styles.hero}>
        <View style={styles.heroTop}>
          <Text style={styles.heroId}>
            #{order.id} · {order.consecutive || 'Sin código'}
          </Text>
          <StatusPill label={order.status ?? '-'} tone={statusTone(order.status)} />
        </View>
        <Text style={styles.heroReference}>{referenceOf(order)}</Text>
        <Text style={styles.heroText}>Lote {order.cut || '-'}</Text>
      </View>

      {canCreate ? (
        <Button
          variant="save"
          icon="plus"
          title="Nueva transformación"
          onPress={() =>
            open(router, '/products/orders/transformation/create', {
              id: id ?? order.technical_sheet?.product?.id,
              orderId: order.id,
            })
          }
        />
      ) : null}

      {origins.length ? (
        origins.map((item) => <OriginCard key={item.id} item={item} destinationOrder={order} />)
      ) : (
        <PageCard title="Orden de origen">
          <Text style={styles.note}>Esta orden no viene de una transformación: no tiene orden de origen registrada.</Text>
        </PageCard>
      )}

      {origins.length ? (
        <Text style={styles.noteSmall}>
          Origen: curva actual de la orden de origen, ya descontada de lo reasignado. Destino: curva de esta orden.
        </Text>
      ) : null}
    </ScrollView>
  )
}

export default TransformationScreen
