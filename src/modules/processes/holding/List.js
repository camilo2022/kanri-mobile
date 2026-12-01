import { useCallback, useRef, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native'
import { useFocusEffect } from 'expo-router'
import Feather from '@expo/vector-icons/Feather'
import Spinner from '../../../components/Spinner'
import { useAuth } from '../../../context/AuthContext'
import { usePageAction } from '../../../context/ChromeContext'
import useCrudList from '../../../hooks/useCrudList'
import { useStyles, useTheme } from '../../../theme/ThemeContext'
import { font } from '../../../theme/fonts'
import { cardShadow, radius, NAV_SPACE } from '../../../theme/layout'
import DropdownMenu, { MenuItem } from '../../../components/DropdownMenu'
import ErrorState from '../../../components/ErrorState'
import Pagination from '../../../components/Pagination'
import SearchInput from '../../../components/SearchInput'
import StatusPill from '../../../components/StatusPill'
import MovementsService from '../../../services/movements.service'
import HoldingTransfer from './Transfer'

/**
 * Unidades almacenadas de un proceso de resguardo (Holding.js de la web): los lotes (movimientos) del proceso con
 * inventario, con lo que hay por talla. Cada tarjeta abre la hoja para devolver unidades a un proceso del lote.
 */
const SORTS = [
  { column: 'updated_at', label: 'Última actualización' },
  { column: 'reference', label: 'Referencia' },
  { column: 'destination', label: 'Destino' },
  { column: 'collection', label: 'Colección' },
  { column: 'garment_type', label: 'Tipo de prenda' },
]

const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 110 + NAV_SPACE, gap: 12 },
  parent: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: t.infoSoft, borderRadius: radius.input, padding: 12 },
  parentText: { flex: 1, fontFamily: font.poppinsSemi, fontSize: 13, color: t.navyText },
  toolbar: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  sortButton: { width: 50, height: 50, borderRadius: radius.input, alignItems: 'center', justifyContent: 'center', backgroundColor: t.surface, borderWidth: 1, borderColor: t.border },
  count: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, backgroundColor: t.surface, borderRadius: radius.card, padding: 14, ...cardShadow },
  badge: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: t.infoSoft },
  body: { flex: 1, gap: 3 },
  name: { fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
  description: { fontFamily: font.inter, fontSize: 13, color: t.gray600 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 5 },
  side: { alignItems: 'flex-end', gap: 6 },
  idText: { fontFamily: font.interBold, fontSize: 11, color: t.textMuted },
  center: { alignItems: 'center', paddingVertical: 48, gap: 10 },
  centerText: { fontFamily: font.montserratBold, fontSize: 11, letterSpacing: 1.5, color: t.gray500 },
  emptyText: { fontFamily: font.inter, fontSize: 14, color: t.textMuted },
})

const sumOf = (details, statuses) =>
  (details ?? []).filter((detail) => statuses.includes(detail.status)).flatMap((detail) => detail.movement_detail_quantities ?? [])

// Una fila por lote: lo recibido (aprobado) menos lo despachado (aprobado o pendiente), por talla
const toRow = (movement) => {
  const detail = movement.production_order_detail
  const model = detail?.model
  const sheet = model?.technical_sheet ?? model?.technical_sheets?.[0]
  const received = sumOf(movement.movement_details_input, ['Aprobado'])
  const dispatched = sumOf(movement.movement_details_output, ['Aprobado', 'Pendiente'])
  const total = (items, sizeId) => items.filter((item) => item.size_id === sizeId).reduce((sum, item) => sum + Number(item.quantity), 0)
  const stock = [...new Map(received.map((item) => [item.size_id, item.size])).entries()]
    .map(([id, size]) => ({ id, name: size?.name ?? '-', available: total(received, id) - total(dispatched, id) }))
    .sort((a, b) => a.id - b.id)
  const lastEntry = (movement.movement_details_input ?? [])
    .filter((item) => item.status === 'Aprobado')
    .map((item) => item.created_at)
    .sort()
    .pop()
  return {
    movement,
    id: movement.id,
    reference: `${model?.code ?? '-'}-${detail?.production_order?.cut ?? '-'}`,
    destination: detail?.destination ?? '-',
    collection: [sheet?.collection?.name ?? 'N/A', sheet?.collection?.description ?? '-'].join(' - '),
    garmentType: [sheet?.garment_type?.settings?.code ?? 'N/A', sheet?.garment_type?.name ?? '-'].join(' - '),
    units: stock.reduce((sum, size) => sum + size.available, 0),
    stock,
    lastEntry: lastEntry ? lastEntry.slice(0, 10) : '-',
  }
}

const HoldingList = ({ processId, name }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const { can } = useAuth()
  const [sortMenu, setSortMenu] = useState(false)
  const [selected, setSelected] = useState(null)

  const fetcher = useCallback((params) => MovementsService.all(params), [])
  const list = useCrudList(fetcher, 'movements', { process_id: processId, with_stock: true }, { column: 'updated_at', dir: 'desc', with_trashed: undefined })
  const { params, rows, pagination, loading, refreshing } = list

  usePageAction('Unidades almacenadas')

  // Al volver a la pantalla se refresca el inventario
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

  const activeSort = SORTS.find((item) => item.column === params.column) ?? SORTS[0]

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={list.refresh} />}
      >
        {name ? (
          <View style={styles.parent}>
            <Feather name="corner-down-right" size={16} color={theme.navyText} />
            <Text style={styles.parentText} numberOfLines={1}>
              Proceso: {name}
            </Text>
          </View>
        ) : null}

        <View style={styles.toolbar}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <SearchInput placeholder="Buscar referencia..." onSearch={list.setSearch} />
          </View>
          <Pressable style={styles.sortButton} onPress={() => setSortMenu(true)} accessibilityLabel="Ordenar">
            <Feather name="sliders" size={20} color={theme.gray700} />
          </Pressable>
        </View>

        {!loading ? (
          <Text style={styles.count}>
            {pagination.total} {pagination.total === 1 ? 'referencia' : 'referencias'} · orden por {activeSort.label.toLowerCase()} {params.dir === 'asc' ? '↑' : '↓'}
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
            <Text style={styles.emptyText}>No hay unidades almacenadas</Text>
          </View>
        ) : (
          rows.map(toRow).map((row) => (
            <Pressable key={row.id} style={styles.row} onPress={() => setSelected(row)} disabled={!can('movements.save')}>
              <View style={styles.badge}>
                <Feather name="archive" size={20} color={theme.navyText} />
              </View>
              <View style={styles.body}>
                <Text style={styles.name} numberOfLines={2}>
                  {row.reference}
                </Text>
                <Text style={styles.description} numberOfLines={1}>
                  Destino: {row.destination}
                </Text>
                <Text style={styles.description} numberOfLines={2}>
                  {row.collection}
                </Text>
                <Text style={styles.description} numberOfLines={2}>
                  {row.garmentType}
                </Text>
                <View style={styles.pills}>
                  <StatusPill label={`${row.units} unidades`} tone="info" />
                  {row.stock
                    .filter((size) => size.available > 0)
                    .map((size) => (
                      <StatusPill key={size.id} label={`${size.name}: ${size.available}`} tone="gray" />
                    ))}
                </View>
                <Text style={styles.count}>Último ingreso: {row.lastEntry}</Text>
              </View>
              <View style={styles.side}>
                <Text style={styles.idText}>#{row.id}</Text>
                {can('movements.save') ? <Feather name="corner-up-left" size={18} color={theme.gray400} /> : null}
              </View>
            </Pressable>
          ))
        )}

        <Pagination current={pagination.current_page} last={pagination.total_pages} perPage={params.per_page} total={pagination.total} onPage={list.setPage} onPerPage={list.setPerPage} />
      </ScrollView>

      {selected ? <HoldingTransfer key={selected.id} row={selected} processId={processId} processName={name} onClose={() => setSelected(null)} onSaved={list.reload} /> : null}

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

export default HoldingList
