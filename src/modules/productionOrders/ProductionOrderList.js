import { useCallback, useEffect, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native'
import Spinner from '../../components/Spinner'
import { useRouter } from 'expo-router'
import { open } from '../../navigation/params'
import Feather from '@expo/vector-icons/Feather'
import { useAuth } from '../../context/AuthContext'
import { usePageAction } from '../../context/ChromeContext'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import ActionSheet from '../../components/ActionSheet'
import DropdownMenu, { MenuItem } from '../../components/DropdownMenu'
import Fab from '../../components/Fab'
import { cardShadow, radius, NAV_SPACE } from '../../theme/layout'
import Pagination from '../../components/Pagination'
import SearchInput from '../../components/SearchInput'
import StatusPill from '../../components/StatusPill'
import useCrudList from '../../hooks/useCrudList'
import ProductionOrdersService from '../../services/productionOrders.service'
import useOpenPdf from '../../hooks/useOpenPdf'
import { SHEET_STATUSES_WITH_LOTS } from '../technicalSheets/sheetModel'
import { DESTINATIONS, curveDetail, referenceOf, statusTone, totalOf } from './productionOrderModel'
import ErrorState from '../../components/ErrorState'

/**
 * Órdenes de producción de un producto (la web las lista desde la ficha técnica, en ProductionOrders/List.js).
 * Primero se busca la ficha técnica del producto (las órdenes cuelgan de ella), y luego el listado paginado del
 * servidor con buscador, orden y tarjetas. La web tiene una tabla con 7 columnas; aquí cada orden es una tarjeta con
 * su código, su lote, su cantidad y sus destinos. Al tocarla se abre /products/orders/view.
 *
 * El orden se elige con el icono junto al buscador (columnas que acepta el backend); por defecto, por ID ascendente
 * como la web.
 */
const SORTS = [
  { column: 'id', label: 'ID' },
  { column: 'consecutive', label: 'Código' },
  { column: 'cut', label: 'Lote' },
  { column: 'status', label: 'Estado' },
  { column: 'created_at', label: 'Creación' },
  { column: 'updated_at', label: 'Actualización' },
]

const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 40 + NAV_SPACE, gap: 12 },
  hero: { backgroundColor: t.surface, borderRadius: radius.card, padding: 16, gap: 4, ...cardShadow },
  heroCode: { fontFamily: font.montserratBold, fontSize: 19, color: t.textEmphasis },
  heroText: { fontFamily: font.inter, fontSize: 13, color: t.gray600 },
  toolbar: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  sortButton: { width: 50, height: 50, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: t.surface, borderWidth: 1, borderColor: t.border },
  count: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  card: { backgroundColor: t.surface, borderRadius: radius.card, padding: 14, gap: 8, ...cardShadow },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  id: { flex: 1, fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  reference: { fontFamily: font.montserratBold, fontSize: 16, color: t.textEmphasis },
  line: { fontFamily: font.inter, fontSize: 13, color: t.gray600 },
  lineStrong: { fontFamily: font.interSemi, color: t.gray700 },
  stats: { flexDirection: 'row', gap: 8, marginTop: 4 },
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

const OrderCard = ({ order, onPress }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const destinations = DESTINATIONS.filter((destination) => curveDetail(order, destination)).length
  return (
    <Pressable
      style={styles.card}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Ver opciones de la orden ${order.consecutive ?? order.id}`}
    >
      <View style={styles.top}>
        <Text style={styles.id}>#{order.id}</Text>
        {order.deleted_at ? <StatusPill label="Inactivo" tone="gray" /> : null}
        <StatusPill label={order.status ?? '-'} tone={statusTone(order.status)} />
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
  const [selected, setSelected] = useState(null)
  const [sortMenu, setSortMenu] = useState(false)
  const activeSort = SORTS.find((item) => item.column === params.column) ?? SORTS[0]

  // Las acciones de la orden van en la hoja que abre al tocarla (como en Productos). Editar y los PDF los habilita la
  // web con products.find y products.update, y solo con la orden activa; los PDF usan las direcciones firmadas del backend
  const actionsFor = (order) => {
    const active = !order.deleted_at
    const actions = [
      { icon: 'eye', label: 'Ver detalle', onPress: () => open(router, '/products/orders/view', { id: productId, orderId: order.id }) },
    ]
    if (can('technical_sheets.production_orders.audit')) {
      actions.push({
        icon: 'clock',
        label: 'Ver historial de cambios',
        onPress: () => open(router, '/audit_timeline', { path: '/technical_sheets/production_orders', permission: 'technical_sheets.production_orders.audit', id: order.id, title: order.consecutive ?? referenceOf(order) }),
      })
    }
    if (active && canEditOrders) {
      actions.push({ icon: 'edit-2', label: 'Editar orden', onPress: () => open(router, '/products/orders/edit', { id: productId, orderId: order.id }) })
      if (order.pdf_url) actions.push({ icon: 'scissors', label: 'PDF de la orden', onPress: () => openPdf(order.pdf_url) })
      if (order.technical_sheet_pdf_url) actions.push({ icon: 'file-text', label: 'PDF de la ficha', onPress: () => openPdf(order.technical_sheet_pdf_url) })
    }
    // "Ver productividad" de la orden (web: permiso products.find): la productividad de la ficha filtrada al lote
    if (active && can('products.find')) {
      actions.push({
        icon: 'activity',
        label: 'Ver productividad',
        onPress: () =>
          open(router, '/products/productivity', {
            sheetId: order.technical_sheet_id ?? sheet.id,
            orderId: order.id,
            title: [referenceOf(order), order.cut].filter(Boolean).join('-'),
          }),
      })
    }
    return actions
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

      <View style={styles.toolbar}>
        <View style={{ flex: 1 }}>
          <SearchInput placeholder="Buscar por código o lote..." onSearch={list.setSearch} />
        </View>
        <Pressable style={styles.sortButton} onPress={() => setSortMenu(true)} accessibilityLabel="Ordenar">
          <Feather name="sliders" size={20} color={theme.gray700} />
        </Pressable>
      </View>

      {!loading ? (
        <Text style={styles.count}>
          {pagination.total} {pagination.total === 1 ? 'orden' : 'órdenes'} · orden por {activeSort.label.toLowerCase()} {params.dir === 'asc' ? '↑' : '↓'}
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
          <OrderCard key={order.id} order={order} onPress={() => setSelected(order)} />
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

    {/* Crear orden: con el permiso de guardar y solo si la ficha está En revisión o Aprobado, como la web */}
    {can('technical_sheets.production_orders.store') && SHEET_STATUSES_WITH_LOTS.includes(sheet.status) ? (
      <Fab label="Crear Orden" onPress={() => open(router, '/products/orders/create', { id: productId })} />
    ) : null}

    <ActionSheet
      visible={!!selected}
      onClose={() => setSelected(null)}
      title={selected ? referenceOf(selected) : ''}
      subtitle={selected ? `Orden #${selected.id}${selected.cut ? ` · Lote ${selected.cut}` : ''}` : ''}
      actions={selected ? actionsFor(selected) : []}
    />

    <DropdownMenu visible={sortMenu} onClose={() => setSortMenu(false)}>
      {SORTS.map((item) => {
        const active = item.column === params.column
        return (
          <MenuItem
            key={item.column}
            label={`${item.label}${active ? (params.dir === 'asc' ? '  ↑' : '  ↓') : ''}`}
            active={active}
            onPress={() => {
              setSortMenu(false)
              list.setSort(item.column, active && params.dir === 'asc' ? 'desc' : 'asc')
            }}
          />
        )
      })}
    </DropdownMenu>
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
