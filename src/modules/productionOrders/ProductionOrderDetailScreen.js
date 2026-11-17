import { useCallback, useState } from 'react'
import { RefreshControl, ScrollView, Text, View } from 'react-native'
import Spinner from '../../components/Spinner'
import { useFocusEffect, useRouter } from 'expo-router'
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
import { PDF_PATHS } from '../../services/pdf.service'
import useOpenPdf from '../../hooks/useOpenPdf'
import {
  DESTINATION_LABELS,
  DESTINATIONS,
  curveDetail,
  curveTotal,
  dateTimeOf,
  piecesOf,
  quantityForSize,
  referenceOf,
  rollsOf,
  sizesOf,
  statusTone,
} from './productionOrderModel'

/**
 * Detalle de una orden de producción (/products/orders/view). La web solo tiene la orden dentro del formulario
 * de edición; aquí se ve en solo lectura: la referencia y el estado arriba, los datos de la orden, la curva por talla
 * de cada destino en tarjetas (la web usa una tabla ancha), las telas, los rollos y las piezas.
 *
 * Desde aquí se abre la edición (/products/orders/edit) si el usuario tiene el permiso de actualizar.
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 40 + NAV_SPACE, gap: 4 },
  editButton: { marginBottom: 16 },
  pdfRow: { flexDirection: 'row', gap: 8, marginBottom: 16 },
  pdfButton: { flex: 1 },
  center: { alignItems: 'center', paddingVertical: 48, gap: 12, paddingHorizontal: 24 },
  centerText: { fontFamily: font.montserratBold, fontSize: 11, letterSpacing: 1.5, color: t.gray500 },
  emptyText: { fontFamily: font.inter, fontSize: 13, color: t.textMuted },
  hero: { backgroundColor: t.surface, borderRadius: radius.card, padding: 16, gap: 8, marginBottom: 16, ...cardShadow },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  heroConsecutive: { flex: 1, fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  heroReference: { fontFamily: font.montserratBold, fontSize: 19, color: t.textEmphasis },
  heroText: { fontFamily: font.inter, fontSize: 13, color: t.gray600 },
  totals: { flexDirection: 'row', gap: 8, marginTop: 4 },
  total: { flex: 1, borderRadius: 12, backgroundColor: t.tertiaryBg, paddingVertical: 10, alignItems: 'center' },
  totalLabel: { fontFamily: font.interBold, fontSize: 9, letterSpacing: 0.6, color: t.gray500 },
  totalValue: { fontFamily: font.montserratBold, fontSize: 16, color: t.textEmphasis, marginTop: 2 },
  destination: { marginBottom: 16 },
  destinationHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  destinationName: { flex: 1, fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
  destinationRef: { fontFamily: font.inter, fontSize: 12, color: t.gray600 },
  sizes: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  size: { width: '48%', flexGrow: 1, borderRadius: 14, borderWidth: 1, borderColor: t.border, padding: 12, gap: 6 },
  sizeName: { fontFamily: font.montserratBold, fontSize: 16, color: t.textEmphasis },
  sizeValue: { fontFamily: font.montserratBold, fontSize: 18, color: t.blueAccent },
  sizeLabel: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  note: { fontFamily: font.inter, fontSize: 13, color: t.gray600, lineHeight: 19 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderTopWidth: 1, borderTopColor: t.border },
  rowFirst: { borderTopWidth: 0 },
  rowName: { flex: 1, fontFamily: font.interSemi, fontSize: 14, color: t.gray700 },
  rowValue: { fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
})

const Total = ({ label, value }) => {
  const styles = useStyles(makeStyles)
  return (
    <View style={styles.total}>
      <Text style={styles.totalLabel}>{label}</Text>
      <Text style={styles.totalValue}>{value}</Text>
    </View>
  )
}

// Curva por talla de un destino: una tarjeta por talla, como las de movimientos
const Destination = ({ destination, order, sizes }) => {
  const styles = useStyles(makeStyles)
  const detail = curveDetail(order, destination)
  return (
    <PageCard title={DESTINATION_LABELS[destination]} style={styles.destination}>
      {detail ? (
        <>
          <Text style={styles.destinationRef}>
            {detail.model?.code ? `Referencia ${detail.model.code}` : 'Sin referencia'}
          </Text>
          <View style={styles.totals}>
            <Total label="TOTAL" value={curveTotal(detail)} />
          </View>
          <View style={[styles.sizes, { marginTop: 12 }]}>
            {sizes.map((size) => (
              <View key={size.id} style={styles.size}>
                <Text style={styles.sizeName}>{size.name}</Text>
                <Text style={styles.sizeValue}>{quantityForSize(detail, size.id)}</Text>
                <Text style={styles.sizeLabel}>unidades</Text>
              </View>
            ))}
          </View>
        </>
      ) : (
        <Text style={styles.note}>Esta orden no tiene curva para este destino.</Text>
      )}
    </PageCard>
  )
}

// Lista de filas con nombre y cantidad (rollos y piezas)
const QuantityRows = ({ rows, empty }) => {
  const styles = useStyles(makeStyles)
  if (!rows.length) return <Text style={styles.note}>{empty}</Text>
  return rows.map((row, index) => (
    <View key={row.id} style={[styles.row, index === 0 && styles.rowFirst]}>
      <Text style={styles.rowName} numberOfLines={2}>
        {row.name}
      </Text>
      <Text style={styles.rowValue}>{row.quantity}</Text>
    </View>
  ))
}

const ProductionOrderDetailScreen = () => {
  const { id: productId, orderId } = useRouteParams(['id', 'orderId'])
  const router = useRouter()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const toast = useToast()
  const { can } = useAuth()
  const allowed = can('technical_sheets.production_orders.find')
  const openPdf = useOpenPdf()
  const [order, setOrder] = useState(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  usePageAction('Ver Orden de Producción')

  const load = () => {
    if (!allowed) return Promise.resolve()
    return ProductionOrdersService.find(orderId)
      .then((response) => setOrder(response.data?.production_order ?? null))
      .catch((error) => {
        toast.error(error?.error?.message ?? error?.message ?? 'No se pudo cargar la orden')
      })
      .finally(() => {
        setLoading(false)
        setRefreshing(false)
      })
  }

  // Se lee cada vez que la pantalla gana foco: así se ven los cambios al volver de editar
  useFocusEffect(
    useCallback(() => {
      load()
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [orderId, allowed]),
  )

  if (!allowed) {
    return (
      <View style={styles.center}>
        <Text style={styles.emptyText}>No tienes permiso para ver esta orden de producción.</Text>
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

  const sizes = sizesOf(order)
  const pieces = piecesOf(order)
  const rolls = rollsOf(order)
  const fabric = order.fabric?.model
  const productTotal = DESTINATIONS.reduce((total, destination) => total + curveTotal(curveDetail(order, destination)), 0)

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
          <Text style={styles.heroConsecutive}>
            #{order.id} · {order.consecutive || 'Sin código'}
          </Text>
          {order.deleted_at ? <StatusPill label="Inactivo" tone="gray" /> : null}
          <StatusPill label={order.status ?? '-'} tone={statusTone(order.status)} />
        </View>
        <Text style={styles.heroReference}>{referenceOf(order)}</Text>
        <Text style={styles.heroText}>Lote {order.cut || '-'}</Text>
        <View style={styles.totals}>
          <Total label="LOTE" value={order.cut || '-'} />
          <Total label="CURVA TOTAL" value={productTotal} />
        </View>
      </View>

      {can('technical_sheets.production_orders.update') ? (
        <Button
          variant="primary"
          icon="edit-2"
          title="Editar orden"
          onPress={() => open(router, '/products/orders/edit', { id: productId, orderId })}
          style={styles.editButton}
        />
      ) : null}

      {/* Los mismos PDF de la lista de la web (permisos products.find y products.update) */}
      {order.uuid && !order.deleted_at && can('products.find') && can('products.update') ? (
        <View style={styles.pdfRow}>
          <View style={styles.pdfButton}>
            <Button
              variant="light"
              icon="scissors"
              title="PDF orden"
              onPress={() => openPdf(PDF_PATHS.productionOrder(order.uuid), `OP-${referenceOf(order)}-${order.cut ?? ''}`)}
            />
          </View>
          <View style={styles.pdfButton}>
            <Button
              variant="light"
              icon="file-text"
              title="PDF ficha"
              onPress={() => openPdf(PDF_PATHS.technicalSheet(order.uuid), `TS-${referenceOf(order)}-${order.cut ?? ''}`)}
            />
          </View>
        </View>
      ) : null}

      <PageCard title="Datos de la orden">
        <InfoLine first icon="hash" label="Código" value={order.consecutive} />
        <InfoLine icon="layers" label="Lote" value={order.cut} />
        <InfoLine icon="percent" label="Eficiencia" value={order.efficiency} />
        <InfoLine icon="maximize-2" label="Ancho" value={order.width} />
        <InfoLine icon="package" label="Bolsillo de tela" value={order.pocket_fabric ? 'Sí' : 'No'} />
        <InfoLine icon="map-pin" label="Lugar de producción" value={order.production_place} />
        <InfoLine icon="calendar" label="Creada" value={dateTimeOf(order.created_at)} />
        <InfoLine icon="clock" label="Última actualización" value={dateTimeOf(order.updated_at)} />
        {order.observation ? (
          <View style={{ paddingTop: 10, borderTopWidth: 1, borderTopColor: theme.border }}>
            <Text style={styles.sizeLabel}>Observación</Text>
            <Text style={styles.note}>{order.observation}</Text>
          </View>
        ) : null}
      </PageCard>

      {DESTINATIONS.map((destination) => (
        <Destination key={destination} destination={destination} order={order} sizes={sizes} />
      ))}

      {can('technical_sheets.production_orders.find') ? (
        <PageCard title="Transformaciones">
          <Button
            variant="light"
            icon="shuffle"
            title="Ver orígenes de esta orden"
            onPress={() => open(router, '/products/orders/transformation', { id: productId, orderId })}
          />
        </PageCard>
      ) : null}

      <PageCard title="Telas">
        {fabric ? (
          <View style={styles.row}>
            <Text style={styles.rowName} numberOfLines={2}>
              {[fabric.name, fabric.description].filter(Boolean).join(' - ') || `Tela ${order.fabric?.model_id ?? ''}`}
            </Text>
          </View>
        ) : (
          <Text style={styles.note}>Esta orden no tiene tela asignada.</Text>
        )}
      </PageCard>

      <PageCard title="Rollos">
        <QuantityRows rows={rolls} empty="Sin rollos registrados." />
      </PageCard>

      <PageCard title="Piezas">
        <QuantityRows rows={pieces} empty="Sin piezas registradas." />
      </PageCard>

    </ScrollView>
  )
}

export default ProductionOrderDetailScreen
