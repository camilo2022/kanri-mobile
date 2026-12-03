import { useCallback, useMemo, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native'
import Spinner from '../../components/Spinner'
import { useRouter } from 'expo-router'
import Feather from '@expo/vector-icons/Feather'
import { useAuth } from '../../context/AuthContext'
import { usePageAction } from '../../context/ChromeContext'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius, NAV_SPACE } from '../../theme/layout'
import ActionSheet from '../../components/ActionSheet'
import DropdownMenu, { MenuHeader, MenuItem } from '../../components/DropdownMenu'
import Pagination from '../../components/Pagination'
import SearchInput from '../../components/SearchInput'
import StatusPill from '../../components/StatusPill'
import useCrudList from '../../hooks/useCrudList'
import { open } from '../../navigation/params'
import MovementsService from '../../services/movements.service'
import { DESTINATION_COLORS, movementRow, movementTone } from './movementModel'
import ErrorState from '../../components/ErrorState'
import MoreDots from '../../components/MoreDots'

/**
 * Listado de movimientos (/movements, igual que movements/List.js de la web): buscador, filtro, paginación del
 * servidor y tarjetas. La web muestra 15 columnas en una tabla; aquí cada movimiento es una tarjeta con su
 * referencia, sus datos y las cantidades (lote, aprobado, inventario, pendiente). Al tocarla se abre /movements/{id}.
 *
 * Filtro: el único que tiene la web es "Solo con inventario" / "Todos los movimientos"; va en el icono de filtro
 * junto al buscador, como en los demás módulos. No hay orden: la web no lo ofrece y el listado llega del más
 * reciente al más antiguo.
 */
const STOCK_FILTERS = [
  { value: true, label: 'Solo con inventario', icon: 'cube-outline' },
  { value: false, label: 'Todos los movimientos', icon: 'layers-outline' },
]

const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 40 + NAV_SPACE, gap: 12 },
  toolbar: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' }, // arriba: el aviso del buscador no baja el botón
  filterButton: { width: 50, height: 50, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: t.surface, borderWidth: 1, borderColor: t.border },
  count: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  card: { backgroundColor: t.surface, borderRadius: radius.card, padding: 14, gap: 8, ...cardShadow },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  id: { flex: 1, fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  destinationRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  destinationBar: { width: 5, height: 20, borderRadius: 3 },
  referenceRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  processPill: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, flexShrink: 0 },
  processDot: { width: 8, height: 8, borderRadius: 4 },
  processText: { fontFamily: font.interBold, fontSize: 12 },
  history: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: t.tertiaryBg },
  reference: { flex: 1, fontFamily: font.montserratBold, fontSize: 16, color: t.textEmphasis },
  line: { fontFamily: font.inter, fontSize: 13, color: t.gray600 },
  lineStrong: { fontFamily: font.interSemi, color: t.gray700 },
  stats: { flexDirection: 'row', gap: 8, marginTop: 4 },
  stat: { flex: 1, borderRadius: 12, backgroundColor: t.tertiaryBg, paddingVertical: 8, paddingHorizontal: 6, alignItems: 'center' },
  statLabel: { fontFamily: font.interBold, fontSize: 9, letterSpacing: 0.6, color: t.gray500 },
  statValue: { fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis, marginTop: 2 },
  statWarn: { color: t.warningDark },
  center: { alignItems: 'center', paddingVertical: 48, gap: 10 },
  centerText: { fontFamily: font.montserratBold, fontSize: 11, letterSpacing: 1.5, color: t.gray500 },
  emptyText: { fontFamily: font.inter, fontSize: 14, color: t.textMuted },
  denied: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
})

const Stat = ({ label, value, warn = false }) => {
  const styles = useStyles(makeStyles)
  return (
    <View style={styles.stat}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={[styles.statValue, warn && styles.statWarn]}>{value}</Text>
    </View>
  )
}

const MovementCard = ({ movement, onSelect }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const row = useMemo(() => movementRow(movement), [movement])
  const processColor = /^#[0-9a-f]{6}$/i.test(row.processColor ?? '') ? row.processColor : theme.navy
  return (
    <Pressable
      style={styles.card}
      onPress={onSelect}
      accessibilityRole="button"
      accessibilityLabel={`Opciones del movimiento ${row.reference}`}
    >
      <View style={styles.top}>
        <Text style={styles.id}>#{row.id}</Text>
        <StatusPill label={row.status} tone={movementTone(row.status)} />
        <MoreDots />
      </View>
      <View style={styles.referenceRow}>
        <Text style={styles.reference} numberOfLines={1}>
          {row.reference}
        </Text>
        <View style={[styles.processPill, { backgroundColor: `${processColor}22`, borderColor: processColor }]}>
          <View style={[styles.processDot, { backgroundColor: processColor }]} />
          <Text style={[styles.processText, { color: processColor }]} numberOfLines={1}>
            {row.process}
          </Text>
        </View>
      </View>
      <Text style={styles.line} numberOfLines={2}>
        <Text style={styles.lineStrong}>{row.trademark}</Text> · {row.collection}
      </Text>
      <Text style={styles.line} numberOfLines={2}>
        {row.garmentType}
      </Text>
      <Text style={styles.line} numberOfLines={2}>
        {row.category} · {row.subcategory}
      </Text>
      <Text style={styles.line} numberOfLines={2}>
        {row.color}
      </Text>
      <View style={styles.destinationRow}>
        <View style={[styles.destinationBar, { backgroundColor: DESTINATION_COLORS[String(row.destination).toUpperCase()] ?? theme.gray400 }]} />
        <Text style={[styles.line, { flex: 1 }]} numberOfLines={2}>
          Destino · {row.destination}
        </Text>
      </View>
      <View style={styles.stats}>
        <Stat label="LOTE" value={row.batch} />
        <Stat label="CANTIDAD" value={row.approved} />
        <Stat label="INVENTARIO" value={row.inventory} />
        <Stat label="PENDIENTE" value={row.pending} warn={row.pending > 0} />
      </View>
    </Pressable>
  )
}

const MovementList = () => {
  const router = useRouter()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const { can } = useAuth()
  const allowed = can('movements.all')

  usePageAction('Listar Movimientos')

  // La búsqueda va en mayúsculas, como en la web (los códigos y marcas se guardan así)
  const fetcher = useCallback(
    (params) => MovementsService.all({ ...params, search: (params.search ?? '').toUpperCase() }),
    [],
  )
  const list = useCrudList(fetcher, 'movements', undefined, { column: 'created_at', dir: 'desc', with_stock: true })
  const { rows, pagination, params, loading, refreshing } = list
  const [filterMenu, setFilterMenu] = useState(false)
  const [selected, setSelected] = useState(null)

  const actionsFor = (movement) => [
    { icon: 'clock', label: 'Ver historial de cambios', disabled: !movement.has_audits || !can('movements.audit'), onPress: () => open(router, '/audit_timeline', { path: '/movements', permission: 'movements.audit', id: movement.id, title: movementRow(movement).reference }) },
    { icon: 'eye', label: 'Entrar al movimiento', disabled: !can('movements.find'), onPress: () => open(router, '/movements/view', { id: movement.id }) },
  ]

  if (!allowed) {
    return (
      <View style={styles.denied}>
        <Text style={styles.emptyText}>No tienes permiso para ver los movimientos.</Text>
      </View>
    )
  }

  return (
    <>
    <ScrollView
      contentContainerStyle={styles.scroll}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={list.refresh} />}
    >
      <View style={styles.toolbar}>
        <View style={{ flex: 1 }}>
          <SearchInput placeholder="Buscar por referencia, marca, colección..." onSearch={list.setSearch} />
        </View>
        <Pressable style={styles.filterButton} onPress={() => setFilterMenu(true)} accessibilityLabel="Filtrar">
          <Feather name="sliders" size={20} color={theme.gray700} />
        </Pressable>
      </View>

      {!loading ? (
        <Text style={styles.count}>
          {pagination.total} {pagination.total === 1 ? 'movimiento' : 'movimientos'}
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
          <Text style={styles.emptyText}>No hay movimientos para mostrar</Text>
        </View>
      ) : (
        rows.map((movement) => (
          <MovementCard
            key={movement.id}
            movement={movement}
            onSelect={() => setSelected(movement)}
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

    <ActionSheet
      visible={!!selected}
      onClose={() => setSelected(null)}
      title={selected ? movementRow(selected).reference : ''}
      subtitle={`Movimiento #${selected?.id ?? ''}`}
      actions={selected ? actionsFor(selected) : []}
    />

    <DropdownMenu visible={filterMenu} onClose={() => setFilterMenu(false)}>
      <MenuHeader title="Filtrar" />
      {STOCK_FILTERS.map((item) => (
        <MenuItem
          key={String(item.value)}
          icon={item.icon}
          label={item.label}
          active={params.with_stock === item.value}
          onPress={() => {
            setFilterMenu(false)
            list.setFilter({ with_stock: item.value })
          }}
        />
      ))}
    </DropdownMenu>
    </>
  )
}

export default MovementList
