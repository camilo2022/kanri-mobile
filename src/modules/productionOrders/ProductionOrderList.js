import { useCallback, useEffect, useMemo, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native'
import Spinner from '../../components/Spinner'
import { useRouter } from 'expo-router'
import { open } from '../../navigation/params'
import Feather from '@expo/vector-icons/Feather'
import { useAuth } from '../../context/AuthContext'
import { usePageAction } from '../../context/ChromeContext'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import Button from '../../components/Button'
import Fab from '../../components/Fab'
import { cardShadow, radius, NAV_SPACE } from '../../theme/layout'
import FilterChips from '../../components/FilterChips'
import Pagination from '../../components/Pagination'
import SearchInput from '../../components/SearchInput'
import StatusPill from '../../components/StatusPill'
import useCrudList from '../../hooks/useCrudList'
import ProductionOrdersService from '../../services/productionOrders.service'
import { PDF_PATHS } from '../../services/pdf.service'
import useOpenPdf from '../../hooks/useOpenPdf'
import { DESTINATIONS, curveDetail, referenceOf, statusTone, totalOf } from './productionOrderModel'
import ErrorState from '../../components/ErrorState'

/**
 * Órdenes de producción de un producto (la web las lista desde la ficha técnica, en ProductionOrders/List.js).
 * Primero se busca la ficha técnica del producto (las órdenes cuelgan de ella), y luego el listado paginado del
 * servidor con buscador, orden y tarjetas. La web tiene una tabla con 7 columnas; aquí cada orden es una tarjeta con
 * su código, su lote, su cantidad y sus destinos. Al tocarla se abre /products/orders/view.
 *
 * Solo se piden columnas que el backend acepta (id, created_at, ...): la web ordena por número por defecto.
 */
const SORTS = [
  { value: 'number', label: 'Número', column: 'id', dir: 'asc' },
  { value: 'recent', label: 'Recientes', column: 'created_at', dir: 'desc' },
]

const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 40 + NAV_SPACE, gap: 12 },
  hero: { backgroundColor: t.surface, borderRadius: radius.card, padding: 16, gap: 4, ...cardShadow },
  heroCode: { fontFamily: font.montserratBold, fontSize: 19, color: t.textEmphasis },
  heroText: { fontFamily: font.inter, fontSize: 13, color: t.gray600 },
  count: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  card: { backgroundColor: t.surface, borderRadius: radius.card, padding: 14, gap: 8, ...cardShadow },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  id: { flex: 1, fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  pdf: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: t.tertiaryBg },
  reference: { fontFamily: font.montserratBold, fontSize: 16, color: t.textEmphasis },
  line: { fontFamily: font.inter, fontSize: 13, color: t.gray600 },
  lineStrong: { fontFamily: font.interSemi, color: t.gray700 },
  stats: { flexDirection: 'row', gap: 8, marginTop: 4 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  action: { flexGrow: 1 },
  stat: { flex: 1, borderRadius: 12, backgroundColor: t.tertiaryBg, paddingVertical: 8, paddingHorizontal: 6, alignItems: 'center' },
  statLabel: { fontFamily: font.interBold, fontSize: 9, letterSpacing: 0.6, color: t.gray500 },
  statValue: { fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis, marginTop: 2 },
  center: { alignItems: 'center', paddingVertical: 48, gap: 10, paddingHorizontal: 24 },
  centerText: { fontFamily: font.montserratBold, fontSize: 11, letterSpacing: 1.5, color: t.gray500 },
  emptyText: { fontFamily: font.inter, fontSize: 14, color: t.textMuted, textAlign: 'center' },
  denied: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
})

const Stat = ({ label, value }) => {
  const styles = useStyles(makeStyles)
  return (
    <View style={styles.stat}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
    </View>
  )
}

const OrderCard = ({ order, onOpen, onPdf, onSheetPdf, onEdit, onHistory, onProductivity }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const destinations = DESTINATIONS.filter((destination) => curveDetail(order, destination)).length
  return (
    <Pressable
      style={styles.card}
      onPress={() => onOpen(order.id)}
      accessibilityRole="button"
      accessibilityLabel={`Abrir orden ${order.consecutive ?? order.id}`}
    >
      <View style={styles.top}>
        <Text style={styles.id}>#{order.id}</Text>
        {order.deleted_at ? <StatusPill label="Inactivo" tone="gray" /> : null}
        <StatusPill label={order.status ?? '-'} tone={statusTone(order.status)} />
        {onHistory ? (
          <Pressable
            style={styles.pdf}
            onPress={onHistory}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={`Ver historial de la orden ${order.consecutive ?? order.id}`}
          >
            <Feather name="clock" size={18} color={theme.blueAccent} />
          </Pressable>
        ) : null}
        <Feather name="chevron-right" size={20} color={theme.gray400} />
      </View>
      <Text style={styles.reference} numberOfLines={1}>
        {referenceOf(order)}
      </Text>
      <Text style={styles.line} numberOfLines={1}>
        <Text style={styles.lineStrong}>Código</Text> {order.consecutive || '-'}
        {'  ·  '}
        <Text style={styles.lineStrong}>Lote</Text> {order.cut || '-'}
      </Text>
      <View style={styles.stats}>
        <Stat label="LOTE" value={order.cut || '-'} />
        <Stat label="CANTIDAD" value={totalOf(order)} />
        <Stat label="DESTINOS" value={`${destinations}/${DESTINATIONS.length}`} />
      </View>
      {/* Como la web: editar, los dos PDF y la productividad solo con la orden activa (los PDF, además, con uuid) */}
      {!order.deleted_at && (onEdit || onProductivity || (order.uuid && (onPdf || onSheetPdf))) ? (
        <View style={styles.actions}>
          {onEdit ? <Button variant="light" size="sm" icon="edit-2" title="Editar" onPress={onEdit} style={styles.action} /> : null}
          {order.uuid && onPdf ? (
            <Button variant="light" size="sm" icon="scissors" title="PDF orden" onPress={() => onPdf(order.uuid)} style={styles.action} />
          ) : null}
          {order.uuid && onSheetPdf ? (
            <Button variant="light" size="sm" icon="file-text" title="PDF ficha" onPress={() => onSheetPdf(order.uuid)} style={styles.action} />
          ) : null}
          {onProductivity ? (
            <Button variant="light" size="sm" icon="activity" title="Productividad" onPress={onProductivity} style={styles.action} />
          ) : null}
        </View>
      ) : null}
    </Pressable>
  )
}

// Lista ya con la ficha técnica resuelta: aquí viven el buscador, el orden y la paginación
const OrderListBody = ({ sheet, productId }) => {
  const router = useRouter()
  const { can } = useAuth()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const canEditOrders = can('products.find') && can('products.update')
  const openPdf = useOpenPdf()

  // La búsqueda va en mayúsculas, como en la web (los códigos se guardan así)
  const fetcher = useCallback(
    (params) =>
      ProductionOrdersService.all(sheet.id, { ...params, search: (params.search ?? '').toUpperCase() }),
    [sheet.id],
  )
  const list = useCrudList(fetcher, 'production_orders', undefined, { column: 'id', dir: 'asc' })
  const { rows, pagination, params, loading, refreshing } = list

  const activeSort = useMemo(
    () => SORTS.find((sort) => sort.column === params.column && sort.dir === params.dir)?.value ?? null,
    [params.column, params.dir],
  )

  const changeSort = (value) => {
    const sort = SORTS.find((item) => item.value === value)
    if (sort) list.setSort(sort.column, sort.dir)
  }

  return (
    <>
    <ScrollView
      contentContainerStyle={styles.scroll}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={list.refresh} />}
    >
      <View style={styles.hero}>
        <Text style={styles.heroCode}>{sheet.product?.code ?? '-'}</Text>
        <Text style={styles.heroText} numberOfLines={2}>
          {[sheet.product?.trademark?.name, sheet.product?.subcategory?.name].filter(Boolean).join(' · ') || 'Ficha técnica'}
        </Text>
      </View>

      <SearchInput placeholder="Buscar por código o lote..." onSearch={list.setSearch} />
      <FilterChips options={SORTS} value={activeSort} onChange={changeSort} />

      {!loading ? (
        <Text style={styles.count}>
          {pagination.total} {pagination.total === 1 ? 'orden' : 'órdenes'}
        </Text>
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
        <View style={styles.center}>
          <Feather name="inbox" size={40} color={theme.gray400} />
          <Text style={styles.emptyText}>No hay órdenes de producción para mostrar</Text>
        </View>
      ) : (
        rows.map((order) => (
          <OrderCard
            key={order.id}
            order={order}
            onOpen={(id) => open(router, '/products/orders/view', { id: productId, orderId: id })}
            onHistory={
              can('audits.all')
                ? () => open(router, '/audit_timeline', { path: '/technical_sheets/production_orders', id: order.id, title: order.consecutive ?? referenceOf(order) })
                : null
            }
            // Editar y PDF: la web los habilita con products.find y products.update
            onEdit={canEditOrders ? () => open(router, '/products/orders/edit', { id: productId, orderId: order.id }) : null}
            // Los PDF se piden con el token (rutas download_* del backend), como openPdf de la web
            onPdf={canEditOrders ? (uuid) => openPdf(PDF_PATHS.productionOrder(uuid), `OP-${referenceOf(order)}-${order.cut ?? ''}`) : null}
            onSheetPdf={canEditOrders ? (uuid) => openPdf(PDF_PATHS.technicalSheet(uuid), `TS-${referenceOf(order)}-${order.cut ?? ''}`) : null}
            // "Ver productividad" de la orden (web: permiso products.find): la productividad de la ficha filtrada al lote
            onProductivity={
              can('products.find')
                ? () =>
                    open(router, '/products/productivity', {
                      sheetId: order.technical_sheet_id ?? sheet.id,
                      orderId: order.id,
                      title: [referenceOf(order), order.cut].filter(Boolean).join('-'),
                    })
                : null
            }
          />
        ))
      )}

      <Pagination
        current={pagination.current_page}
        last={pagination.total_pages}
        perPage={params.per_page}
        total={pagination.total}
        onPage={list.setPage}
        onPerPage={list.setPerPage}
      />
    </ScrollView>

    {/* Crear orden: solo con el permiso de guardar, como la web (technical_sheets.production_orders.store) */}
    {can('technical_sheets.production_orders.store') ? (
      <Fab label="Crear Orden" onPress={() => open(router, '/products/orders/create', { id: productId })} />
    ) : null}
    </>
  )
}

/**
 * @param {string|number} productId - Producto del que se listan sus órdenes (ruta /products/orders)
 */
const ProductionOrderList = ({ productId }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const { can } = useAuth()
  const allowed = can('technical_sheets.production_orders.all')
  // Guarda la respuesta junto al producto que la pidió: si cambia el producto, la ficha anterior no se reutiliza
  const [result, setResult] = useState({ productId: null, sheet: null, error: null })

  usePageAction('Órdenes de Producción')

  useEffect(() => {
    if (!allowed) return undefined
    let active = true
    ProductionOrdersService.findTechnicalSheet(productId)
      .then((response) => {
        if (active) setResult({ productId, sheet: response.data?.technical_sheet ?? null, error: null })
      })
      .catch((error) => {
        if (active) {
          setResult({
            productId,
            sheet: null,
            error: error?.error?.message ?? error?.message ?? 'No se pudo cargar la ficha técnica',
          })
        }
      })
    return () => {
      active = false
    }
  }, [productId, allowed])

  const current = result.productId === productId ? result : null
  const sheet = current?.sheet ?? null
  const sheetError = current?.error ?? null

  if (!allowed) {
    return (
      <View style={styles.denied}>
        <Text style={styles.emptyText}>No tienes permiso para ver las órdenes de producción.</Text>
      </View>
    )
  }

  if (sheetError) {
    return (
      <View style={styles.center}>
        <Feather name="alert-circle" size={40} color={theme.danger} />
        <Text style={styles.emptyText}>{sheetError}</Text>
      </View>
    )
  }

  if (!sheet) {
    return (
      <View style={styles.center}>
        <Spinner screen>
          <Text style={styles.centerText}>CARGANDO FICHA TÉCNICA...</Text>
        </Spinner>
      </View>
    )
  }

  return <OrderListBody sheet={sheet} productId={productId} />
}

export default ProductionOrderList
