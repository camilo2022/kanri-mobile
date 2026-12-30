import { useCallback, useEffect, useRef, useState } from 'react'
import { Image, Pressable, RefreshControl, ScrollView, Text, View, useWindowDimensions } from 'react-native'
import Spinner from '../../components/Spinner'
import { useFocusEffect, useRouter } from 'expo-router'
import Feather from '@expo/vector-icons/Feather'
import { useAuth } from '../../context/AuthContext'
import { usePageAction } from '../../context/ChromeContext'
import useCrudList from '../../hooks/useCrudList'
import useListFilters from '../../hooks/useListFilters'
import ProductsService from '../../services/products.service'
import useOpenPdf from '../../hooks/useOpenPdf'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius, NAV_SPACE } from '../../theme/layout'
import ActionSheet from '../../components/ActionSheet'
import DropdownMenu, { MenuItem } from '../../components/DropdownMenu'
import Fab from '../../components/Fab'
import FilterSheet from '../../components/FilterSheet'
import { ActiveFilters, FilterButton } from '../../components/ListFilters'
import Pagination from '../../components/Pagination'
import SearchInput from '../../components/SearchInput'
import StatusPill from '../../components/StatusPill'
import { fileUrl } from '../trademarks/fileUrl'
import { open } from '../../navigation/params'
import { processesService } from '../../services/processes.service'
import PhotoViewer from './PhotoViewer'
import { PRODUCT_FILTER_FIELDS, fetchProductFilterOptions } from './filters'
import PickerSheet from '../collectionManagement/PickerSheet'
import TechnicalSheetsService from '../../services/technicalSheets.service'
import { nextSheetStatuses } from '../technicalSheets/sheetModel'
import { useToast } from '../../context/ToastContext'
import ErrorState from '../../components/ErrorState'
import MoreDots from '../../components/MoreDots'

/**
 * Listado de productos (Products > List.js de la web) con el patrón móvil: buscador, filtros por columna y orden
 * arriba, una tarjeta por producto (foto de la ficha técnica, referencia, marca, categoría y estado de la ficha)
 * que al tocarla abre la hoja de acciones (Ver, Editar) y botón flotante "+" para crear. Los permisos y las
 * condiciones de cada botón son los de la web.
 */

// El backend solo ordena por id, name, description y fechas; los productos no tienen name ni description,
// así que la referencia (code) no se puede ordenar en el servidor.
const SORTS = [
  { column: 'id', label: 'ID' },
  { column: 'created_at', label: 'Creación' },
  { column: 'updated_at', label: 'Actualización' },
]

// Colores del estado de la ficha técnica, como getStatusClass de la web
const SHEET_TONES = { Aprobado: 'success', 'En revision': 'info', Pendiente: 'warning', Cancelado: 'danger' }
// El backend guarda "En revision" sin tilde; en pantalla se muestra bien escrito
const sheetStatusLabel = (status) => (status === 'En revision' ? 'En revisión' : status)

const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 110 + NAV_SPACE, gap: 12 },
  toolbar: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' }, // arriba: el aviso del buscador no baja los botones
  sortButton: { width: 50, height: 50, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: t.surface, borderWidth: 1, borderColor: t.border },
  count: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  row: { gap: 12, backgroundColor: t.surface, borderRadius: radius.card, padding: 14, ...cardShadow },
  rowInactive: { opacity: 0.6 },
  // Renglón del medio: las fotos grandes a la izquierda y, al lado, los datos cortos en dos columnas
  middle: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  info: { flex: 1, minWidth: 0, gap: 10 },
  // Pila de fotos: la delantera al frente y la trasera detrás, un poco girada para que se note que hay otra
  stack: { width: 116, height: 128 },
  stackNarrow: { width: 96, height: 108 },
  stackBack: { position: 'absolute', left: 22, top: 0, transform: [{ rotate: '9deg' }], opacity: 0.9 },
  stackFront: { position: 'absolute', left: 0, top: 10, transform: [{ rotate: '-3deg' }] },
  stackSingle: { position: 'relative', left: 0, top: 6, transform: [] },
  badge: { position: 'absolute', right: 0, bottom: 0, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: t.navy },
  badgeText: { fontFamily: font.interBold, fontSize: 11, color: t.onBrand },
  // Fondo blanco fijo: las fotos de la ficha suelen tener fondo claro
  thumb: { width: 62, height: 72, borderRadius: 12, borderWidth: 1, borderColor: t.border, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  thumbBig: { width: 90, height: 114 },
  thumbBigNarrow: { width: 74, height: 94 },
  thumbImage: { width: '100%', height: '100%' },
  // El código va debajo de "Referencia"; la etiqueta de estado, el ID y el menú quedan al final y, si no caben, bajan de renglón
  head: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  headTitle: { flex: 1, minWidth: 0, gap: 1 },
  refLabel: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  code: { fontFamily: font.montserratBold, fontSize: 13, color: t.textEmphasis },
  headEnd: { flexDirection: 'row', alignItems: 'flex-start', gap: 4, flexShrink: 0 },
  pills: { alignItems: 'flex-end', gap: 4 },
  photoCol: { position: 'relative' },
  idChip: { position: 'absolute', top: 0, left: 0, zIndex: 2, borderRadius: 8, paddingHorizontal: 7, paddingVertical: 2, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border },
  // Marca en su renglón y, debajo, grupo y categoría uno frente al otro, cada uno con su nombre arriba
  pair: { flexDirection: 'row', gap: 10 },
  cell: { flex: 1, minWidth: 0, gap: 1 },
  cellLabel: { fontFamily: font.inter, fontSize: 11, color: t.textMuted },
  cellValue: { fontFamily: font.interSemi, fontSize: 13, color: t.gray800 },
  // Datos largos (subcategoría, ficha técnica, colección) abajo, a todo el ancho: nombre a la izquierda y valor a la derecha
  details: { borderTopWidth: 1, borderTopColor: t.border, paddingTop: 10, gap: 8 },
  detailRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  detailLabel: { width: 96, fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  detailValue: { flex: 1, fontFamily: font.interSemi, fontSize: 13, color: t.gray800 },
  side: { alignItems: 'flex-end', gap: 6 },
  idText: { fontFamily: font.interBold, fontSize: 10, color: t.textMuted },
  center: { alignItems: 'center', paddingVertical: 48, gap: 10 },
  centerText: { fontFamily: font.montserratBold, fontSize: 11, letterSpacing: 1.5, color: t.gray500 },
  emptyText: { fontFamily: font.inter, fontSize: 14, color: t.textMuted },
})

const ProductList = () => {
  const openPdf = useOpenPdf()
  const router = useRouter()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const { can } = useAuth()
  const [sortMenu, setSortMenu] = useState(false)
  const [selected, setSelected] = useState(null)
  const [preview, setPreview] = useState(null)
  const list = useCrudList(ProductsService.all, 'products')
  const { params, rows, pagination, loading, refreshing } = list
  const filters = useListFilters({ list, fields: PRODUCT_FILTER_FIELDS, fetchOptions: fetchProductFilterOptions })

  usePageAction('Listar Productos')

  // Al volver de crear o editar, se refresca el listado
  const firstFocus = useRef(true)
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false
        return
      }
      list.reload()
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  )

  // Procesos de la ficha (el submenú "Editar proceso" de la web). Se piden una sola vez
  const [processes, setProcesses] = useState([])
  const [submenu, setSubmenu] = useState(null)
  const { width: screenWidth } = useWindowDimensions()
  // Celulares angostos: los datos van en una sola columna y la pila de fotos se achica
  const narrow = screenWidth < 380
  const [statusRow, setStatusRow] = useState(null) // producto cuya ficha cambia de estado
  const toast = useToast()
  useEffect(() => {
    processesService
      .all({ in_technical_sheet: true })
      .then((body) => setProcesses(Array.isArray(body?.data?.processes) ? body.data.processes : []))
      .catch(() => {})
  }, [])

  // Mismas acciones y condiciones que los botones de la tabla de la web (Products > List.js): todas piden products.find y
  // products.update; un producto inactivo o que no es "original" no se edita; sin ficha se ofrece crearla y con ficha
  // se puede editarla, editar un proceso, cambiar su estado, transformar un lote y listar sus órdenes de producción
  const actionsFor = (row) => {
    const inactive = !!row.deleted_at
    const allowed = can('products.find') && can('products.update')
    const sheet = row.technical_sheet
    const editable = !inactive && allowed && !!row.original
    const actions = [
      // Toda la información de las columnas de la tabla web (producto, ficha técnica, fotos y estado por proceso)
      {
        icon: 'eye',
        label: 'Ver detalle',
        onPress: () => open(router, '/products/view', { id: row.id, product: row }),
      },
    ]
    // La web muestra "Editar producto" a todo producto activo (no exige que sea "original"), con products.find y update
    if (!inactive) {
      actions.push({
        icon: 'edit-2',
        label: 'Editar producto',
        disabled: !allowed,
        onPress: () => open(router, '/products/edit', { id: row.id }),
      })
    }
    if (sheet) {
      actions.push(
        {
          icon: 'file-text',
          label: 'Editar ficha técnica',
          disabled: !editable,
          onPress: () => open(router, '/products/technical-sheet/edit', { id: row.id }),
        },
        {
          icon: 'share-2',
          label: 'Editar proceso',
          disabled: !editable,
          onPress: () => setSubmenu({ type: 'processes', row }),
        },
        {
          icon: 'refresh-cw',
          label: 'Cambiar estado de ficha técnica',
          disabled: !editable,
          onPress: () => setStatusRow(row),
        },
      )
      // Un lote cancelado no se transforma
      if (sheet.production_orders?.some((order) => order.status !== 'Cancelado')) {
        actions.push({
          icon: 'repeat',
          label: 'Transformar',
          disabled: !editable,
          onPress: () => setSubmenu({ type: 'orders', row }),
        })
      }
      actions.push({
        icon: 'clipboard',
        label: 'Listar órdenes de producción',
        disabled: !editable,
        onPress: () => open(router, '/products/orders', { id: row.id }),
      })
      // Ficha de procesos en PDF (la web: botón de descarga; solo con producto activo, ficha con uuid y products.find)
      if (!inactive && sheet.uuid) {
        actions.push({
          icon: 'download',
          label: 'Descargar ficha de procesos',
          disabled: !can('products.find'),
          // Dirección firmada que envía el backend en la fila, como openPdf de la web
          onPress: () => openPdf(row.process_pdf_url),
        })
      }
      // Productividad de la referencia (la web: botón "Ver productividad"; producto activo con ficha y products.find)
      if (!inactive && sheet.id) {
        actions.push({
          icon: 'activity',
          label: 'Ver productividad',
          disabled: !can('products.find'),
          onPress: () => open(router, '/products/productivity', { sheetId: sheet.id, title: row.code }),
        })
      }
    } else {
      actions.push({
        icon: 'plus',
        label: 'Agregar ficha técnica',
        disabled: inactive || !allowed,
        onPress: () => open(router, '/products/technical-sheet/create', { id: row.id }),
      })
    }
    // Historial de cambios del producto (la web lo muestra con el botón del reloj; pide products.audit)
    // Un producto original con ficha ofrece dos historiales: el del producto y el de la ficha técnica
    const withSheetHistory = row.original && sheet
    actions.push({
      icon: 'clock',
      label: withSheetHistory ? 'Historial del producto' : 'Ver historial de cambios',
      disabled: !row.has_audits || !can('products.audit'),
      onPress: () => open(router, '/audit_timeline', { path: '/products', permission: 'products.audit', id: row.id, title: row.code }),
    })
    if (withSheetHistory) {
      actions.push({
        icon: 'clock',
        label: 'Historial de la ficha técnica',
        disabled: !row.technical_sheet_has_audits || !can('products.audit'),
        onPress: () => open(router, '/audit_timeline', { path: '/technical_sheets', permission: 'products.audit', id: sheet.id, title: row.code }),
      })
    }
    return actions
  }

  // Segundo nivel: elegir el proceso a editar o el lote a transformar
  const submenuActions = () => {
    if (!submenu) return []
    const { row } = submenu
    if (submenu.type === 'processes') {
      return processes.map((process, index) => ({
        icon: 'chevron-right',
        label: `${index + 1}. ${process.name?.charAt(0).toUpperCase()}${process.name?.slice(1).toLowerCase()}`,
        onPress: () => open(router, '/products/technical-sheet/processes/edit', { id: row.id, processId: process.id }),
      }))
    }
    return (row.technical_sheet?.production_orders ?? []).filter((order) => order.status !== 'Cancelado').map((order) => ({
      icon: 'chevron-right',
      label: `Lote ${order.cut}`,
      onPress: () => open(router, '/products/orders/transformation/create', { id: row.id, orderId: order.id }),
    }))
  }

  const activeSort = SORTS.find((item) => item.column === params.column) ?? SORTS[0]

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={list.refresh} />}
      >
        <View style={styles.toolbar}>
          <View style={{ flex: 1 }}>
            {/* La web escribe la búsqueda en mayúsculas (las referencias se guardan así) */}
            <SearchInput placeholder="Buscar productos..." onSearch={(text) => list.setSearch((text ?? '').toUpperCase())} />
          </View>
          <FilterButton filters={filters} style={styles.sortButton} />
          <Pressable style={styles.sortButton} onPress={() => setSortMenu(true)} accessibilityLabel="Ordenar">
            <Feather name="sliders" size={20} color={theme.gray700} />
          </Pressable>
        </View>
        <ActiveFilters filters={filters} />

        {!loading ? (
          <Text style={styles.count}>
            {pagination.total} {pagination.total === 1 ? 'producto' : 'productos'} · orden por {activeSort.label.toLowerCase()} {params.dir === 'asc' ? '↑' : '↓'}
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
            <Text style={styles.emptyText}>No hay datos para mostrar</Text>
          </View>
        ) : (
          rows.map((row) => {
            const inactive = !!row.deleted_at
            const sheet = row.technical_sheet
            const photo = fileUrl(sheet?.photo_d?.path)
            const backPhoto = fileUrl(sheet?.photo_t?.path)
            const sheetStatus = sheet?.status
            const group = row.trademark?.group?.[0]?.name
            const category = row.subcategory?.category?.[0]?.name
            return (
              <Pressable key={row.id} style={[styles.row, inactive && styles.rowInactive]} onPress={() => setSelected(row)}>
                {/* Un solo bloque arriba: fotos a la izquierda y, a su lado, referencia con el estado al extremo, marca, y grupo frente a categoría */}
                <View style={styles.middle}>
                  <View style={styles.photoCol}>
                    {photo || backPhoto ? (
                      // Tocar la pila abre la galería (delantera y trasera): se desliza de lado para ver la otra
                      <Pressable
                        style={[styles.stack, narrow && styles.stackNarrow]}
                        onPress={() =>
                          setPreview({
                            photos: [photo && { uri: photo, title: `${row.code ?? ''} · Foto Delantera` }, backPhoto && { uri: backPhoto, title: `${row.code ?? ''} · Foto Trasera` }].filter(Boolean),
                            index: 0,
                          })
                        }
                        accessibilityLabel="Ver fotos"
                      >
                        {photo && backPhoto ? (
                          <View style={[styles.thumb, narrow ? styles.thumbBigNarrow : styles.thumbBig, styles.stackBack, narrow && { left: 18 }]}>
                            <Image source={{ uri: backPhoto }} style={styles.thumbImage} resizeMode="contain" resizeMethod="resize" />
                          </View>
                        ) : null}
                        <View style={[styles.thumb, narrow ? styles.thumbBigNarrow : styles.thumbBig, photo && backPhoto ? styles.stackFront : styles.stackSingle]}>
                          <Image source={{ uri: photo ?? backPhoto }} style={styles.thumbImage} resizeMode="contain" resizeMethod="resize" />
                        </View>
                        {photo && backPhoto ? (
                          <View style={styles.badge}>
                            <Text style={styles.badgeText}>2</Text>
                          </View>
                        ) : null}
                      </Pressable>
                    ) : (
                      <View style={[styles.thumb, narrow ? styles.thumbBigNarrow : styles.thumbBig]}>
                        <Feather name="package" size={30} color={theme.gray400} />
                      </View>
                    )}
                    <View style={styles.idChip}>
                      <Text style={styles.idText}>#{row.id}</Text>
                    </View>
                  </View>

                  <View style={styles.info}>
                    <View style={styles.head}>
                      <View style={styles.headTitle}>
                        <Text style={styles.refLabel}>Referencia</Text>
                        <Text style={styles.code} numberOfLines={2}>
                          {row.code || '-'}
                        </Text>
                      </View>
                      <View style={styles.headEnd}>
                        <View style={styles.pills}>
                          <StatusPill label={sheetStatus ? sheetStatusLabel(sheetStatus) : 'Sin ficha técnica'} tone={sheetStatus ? (SHEET_TONES[sheetStatus] ?? 'gray') : 'gray'} />
                          {inactive ? <StatusPill label="Inactivo" tone="danger" /> : null}
                        </View>
                        <MoreDots />
                      </View>
                    </View>

                    {row.trademark?.name ? (
                      <View style={styles.cell}>
                        <Text style={styles.cellLabel}>Marca</Text>
                        <Text style={styles.cellValue} numberOfLines={1}>
                          {row.trademark.name}
                        </Text>
                      </View>
                    ) : null}

                    {group || category ? (
                      <View style={styles.pair}>
                        {[
                          ['Grupo', group],
                          ['Categoría', category],
                        ]
                          .filter(([, value]) => value)
                          .map(([label, value]) => (
                            <View key={label} style={styles.cell}>
                              <Text style={styles.cellLabel}>{label}</Text>
                              <Text style={styles.cellValue} numberOfLines={2}>
                                {value}
                              </Text>
                            </View>
                          ))}
                      </View>
                    ) : null}
                  </View>
                </View>

                {/* Los datos más largos, debajo y a todo el ancho */}
                {[
                  ['Subcategoría', row.subcategory?.name],
                  ['Ficha técnica', sheet?.code ? `${sheet.code}${sheet.consecutive ? ` · ${sheet.consecutive}` : ''}` : null],
                  ['Colección', sheet?.collection?.name ? `${sheet.collection.name}${sheet.collection.description ? ` - ${sheet.collection.description}` : ''}` : null],
                ].some(([, value]) => value) ? (
                  <View style={styles.details}>
                    {[
                      ['Subcategoría', row.subcategory?.name],
                      ['Ficha técnica', sheet?.code ? `${sheet.code}${sheet.consecutive ? ` · ${sheet.consecutive}` : ''}` : null],
                      ['Colección', sheet?.collection?.name ? `${sheet.collection.name}${sheet.collection.description ? ` - ${sheet.collection.description}` : ''}` : null],
                    ]
                      .filter(([, value]) => value)
                      .map(([label, value]) => (
                        <View key={label} style={styles.detailRow}>
                          <Text style={styles.detailLabel}>{label}</Text>
                          <Text style={styles.detailValue}>{value}</Text>
                        </View>
                      ))}
                  </View>
                ) : null}
              </Pressable>
            )
          })
        )}

        <Pagination current={pagination.current_page} last={pagination.total_pages} perPage={params.per_page} total={pagination.total} onPage={list.setPage} onPerPage={list.setPerPage} />
      </ScrollView>

      {can('products.store') ? <Fab label="Agregar Producto" onPress={() => router.push('/products/create')} /> : null}

      <ActionSheet
        visible={!!selected}
        onClose={() => setSelected(null)}
        title={selected?.code ?? ''}
        subtitle={`Producto #${selected?.id ?? ''}${selected?.trademark?.name ? ` · ${selected.trademark.name}` : ''}`}
        actions={selected ? actionsFor(selected) : []}
      />

      <ActionSheet
        visible={!!submenu}
        onClose={() => setSubmenu(null)}
        title={submenu?.type === 'processes' ? 'Editar proceso' : 'Transformar'}
        subtitle={submenu ? `${submenu.row.code} · ${submenu.type === 'processes' ? 'Elige el proceso' : 'Elige el lote'}` : ''}
        actions={submenuActions()}
      />

      <FilterSheet title="Filtrar Productos" filters={filters} />

      <PhotoViewer photo={preview} onClose={() => setPreview(null)} />
      {statusRow ? (
        <PickerSheet
          visible
          onClose={() => setStatusRow(null)}
          title="Cambiar estado de la ficha técnica"
          subtitle={statusRow.code}
          icon="flag"
          options={nextSheetStatuses(['Pendiente', 'En revision', 'Aprobado', 'Cancelado'], statusRow.technical_sheet?.status).map((status) => ({ id: status, name: status === 'En revision' ? 'En revisión' : status }))}
          selectedId={statusRow.technical_sheet?.status}
          tone={(option) => SHEET_TONES[option.id]}
          onSelect={async (option) => {
            const row = statusRow
            setStatusRow(null)
            if (option.id === row.technical_sheet?.status) return
            try {
              await TechnicalSheetsService.update(row.technical_sheet.id, { status: option.id })
              toast.success('Estado de la ficha técnica actualizado')
              list.reload()
            } catch (error) {
              // El backend explica por qué no se puede (paso no permitido, procesos sin aprobar, lotes) en errors.status
              toast.error(error?.errors?.status?.[0] ?? error?.error?.message ?? error?.message ?? 'No se pudo cambiar el estado')
            }
          }}
        />
      ) : null}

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
    </View>
  )
}

export default ProductList
