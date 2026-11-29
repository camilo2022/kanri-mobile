import { useCallback, useRef, useState } from 'react'
import { Image, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native'
import Spinner from '../../components/Spinner'
import { useFocusEffect, useRouter } from 'expo-router'
import Feather from '@expo/vector-icons/Feather'
import { useAuth } from '../../context/AuthContext'
import { useConfirm } from '../../context/ConfirmContext'
import { useToast } from '../../context/ToastContext'
import { usePageAction } from '../../context/ChromeContext'
import useCrudList from '../../hooks/useCrudList'
import TrademarksService from '../../services/trademarks.service'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius, NAV_SPACE } from '../../theme/layout'
import ActionSheet from '../../components/ActionSheet'
import DropdownMenu, { MenuItem } from '../../components/DropdownMenu'
import Fab from '../../components/Fab'
import FilterChips from '../../components/FilterChips'
import Pagination from '../../components/Pagination'
import SearchInput from '../../components/SearchInput'
import StatusPill from '../../components/StatusPill'
import { open } from '../../navigation/params'
import { fileUrl } from './fileUrl'
import ErrorState from '../../components/ErrorState'

/**
 * Listado de marcas (Trademarks > List.js de la web) con el patrón móvil: buscador y orden arriba, fichas de filtro,
 * una tarjeta por marca (logo, nombre, descripción y grupo) que al tocarla abre la hoja de acciones (Editar,
 * Configuración, Desactivar / Activar) y botón flotante "+" para crear. Los permisos son los mismos de la web.
 */
const SORTS = [
  { column: 'id', label: 'ID' },
  { column: 'name', label: 'Nombre' },
  { column: 'description', label: 'Descripción' },
]

const FILTERS = [
  { value: true, label: 'Todos' },
  { value: false, label: 'Activos' },
]

const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 110 + NAV_SPACE, gap: 12 },
  toolbar: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' }, // arriba: el aviso del buscador no baja los botones
  sortButton: { width: 50, height: 50, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: t.surface, borderWidth: 1, borderColor: t.border },
  count: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: t.surface, borderRadius: radius.card, padding: 14, ...cardShadow },
  rowInactive: { opacity: 0.6 },
  // Fondo blanco fijo: los logos suelen ser PNG con transparencia pensados para fondo claro
  logo: { width: 60, height: 60, borderRadius: 14, borderWidth: 1, borderColor: t.border, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  logoImage: { width: '100%', height: '100%' },
  logoInitial: { fontFamily: font.montserratBold, fontSize: 20, color: '#24247f' },
  body: { flex: 1, gap: 2 },
  name: { fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
  description: { fontFamily: font.inter, fontSize: 13, color: t.gray600 },
  group: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4, alignSelf: 'flex-start', backgroundColor: t.tertiaryBg, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  groupText: { fontFamily: font.inter, fontSize: 11, color: t.gray700 },
  side: { alignItems: 'flex-end', gap: 6 },
  idText: { fontFamily: font.interBold, fontSize: 11, color: t.textMuted },
  center: { alignItems: 'center', paddingVertical: 48, gap: 10 },
  centerText: { fontFamily: font.montserratBold, fontSize: 11, letterSpacing: 1.5, color: t.gray500 },
  emptyText: { fontFamily: font.inter, fontSize: 14, color: t.textMuted },
})

const TrademarkList = () => {
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const { can } = useAuth()
  const [sortMenu, setSortMenu] = useState(false)
  const [selected, setSelected] = useState(null)
  const list = useCrudList(TrademarksService.all, 'trademarks')
  const { params, rows, pagination, loading, refreshing } = list

  usePageAction('Listar Marcas')

  // Al volver de crear, editar o configurar, se refresca el listado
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

  const toggleActive = async (row) => {
    const active = !row.deleted_at
    const verb = active ? 'desactivar' : 'activar'
    const ok = await confirm({
      icon: 'warning',
      title: `${active ? 'Desactivar' : 'Activar'} Marca`,
      message: `Estás a punto de ${verb} la marca`,
      emphasis: row.name,
      question: '¿Deseas continuar?',
      confirmText: `Sí, ${verb}`,
      cancelText: 'No, cancelar',
      danger: active,
      success: !active,
    })
    if (!ok) {
      toast.info('Acción cancelada')
      return
    }
    try {
      await (active ? TrademarksService.remove(row.id) : TrademarksService.restore(row.id))
      toast.success(`Marca ${active ? 'desactivada' : 'activada'} con éxito`)
      list.reload()
    } catch (error) {
      toast.error(error?.error?.message ?? 'No se pudo completar la acción')
    }
  }

  // Mismas acciones y permisos que los botones de la tabla de la web
  const actionsFor = (row) => {
    const inactive = !!row.deleted_at
    return [
      { icon: 'clock', label: 'Ver historial de cambios', disabled: !row.has_audits || !can('trademarks.audit'), onPress: () => open(router, '/audit_timeline', { path: '/trademarks', permission: 'trademarks.audit', id: row.id, title: row.name }) },
      {
        icon: 'edit-2',
        label: 'Editar',
        disabled: inactive || !can('trademarks.find') || !can('trademarks.update'),
        onPress: () => open(router, '/trademarks/edit', { id: row.id }),
      },
      {
        icon: 'settings',
        label: 'Configuración',
        disabled: inactive || !can('trademarks.settings'),
        onPress: () => open(router, '/trademarks/settings', { id: row.id }),
      },
      inactive
        ? { icon: 'rotate-ccw', label: 'Activar marca', success: true, disabled: !can('trademarks.restore'), onPress: () => toggleActive(row) }
        : { icon: 'trash-2', label: 'Desactivar marca', danger: true, disabled: !can('trademarks.delete'), onPress: () => toggleActive(row) },
    ]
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
          <View style={{ flex: 1, minWidth: 0 }}>
            <SearchInput placeholder="Buscar marca..." onSearch={list.setSearch} />
          </View>
          <Pressable style={styles.sortButton} onPress={() => setSortMenu(true)} accessibilityLabel="Ordenar">
            <Feather name="sliders" size={20} color={theme.gray700} />
          </Pressable>
        </View>

        <FilterChips options={FILTERS} value={params.with_trashed} onChange={list.setTrashed} />
        {!loading ? (
          <Text style={styles.count}>
            {pagination.total} {pagination.total === 1 ? 'marca' : 'marcas'} · orden por {activeSort.label.toLowerCase()}{' '}
            {params.dir === 'asc' ? '↑' : '↓'}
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
            const logo = fileUrl(row.logo?.path)
            return (
              <Pressable key={row.id} style={[styles.row, inactive && styles.rowInactive]} onPress={() => setSelected(row)}>
                <View style={styles.logo}>
                  {logo ? (
                    <Image source={{ uri: logo }} style={styles.logoImage} resizeMode="contain" resizeMethod="resize" />
                  ) : (
                    <Feather name="award" size={24} color={theme.navyText} />
                  )}
                </View>
                <View style={styles.body}>
                  <Text style={styles.name} numberOfLines={2}>
                    {row.name}
                  </Text>
                  {row.description ? (
                    <Text style={styles.description} numberOfLines={2}>
                      {row.description}
                    </Text>
                  ) : null}
                  <View style={styles.group}>
                    <Feather name="layers" size={11} color={theme.gray600} />
                    <Text style={styles.groupText}>{row.group?.[0]?.name || 'Sin grupo'}</Text>
                  </View>
                </View>
                <View style={styles.side}>
                  <Text style={styles.idText}>#{row.id}</Text>
                  {inactive ? <StatusPill label="Inactivo" tone="danger" /> : <Feather name="more-vertical" size={18} color={theme.gray400} />}
                </View>
              </Pressable>
            )
          })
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

      {can('trademarks.store') ? <Fab label="Agregar Marca" onPress={() => router.push('/trademarks/create')} /> : null}

      <ActionSheet
        visible={!!selected}
        onClose={() => setSelected(null)}
        title={selected?.name ?? ''}
        subtitle={`Marca #${selected?.id ?? ''}${selected?.group?.[0]?.name ? ` · ${selected.group[0].name}` : ''}`}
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
    </View>
  )
}

export default TrademarkList
