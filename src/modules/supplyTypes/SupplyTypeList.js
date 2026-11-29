import { useCallback, useRef, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native'
import Spinner from '../../components/Spinner'
import { useFocusEffect, useRouter } from 'expo-router'
import Feather from '@expo/vector-icons/Feather'
import { useAuth } from '../../context/AuthContext'
import { useConfirm } from '../../context/ConfirmContext'
import { useToast } from '../../context/ToastContext'
import { usePageAction } from '../../context/ChromeContext'
import useCrudList from '../../hooks/useCrudList'
import { open } from '../../navigation/params'
import { supplyTypesService } from '../../services/supplyTypes.service'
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
import { BusyOverlay, ImportReportModal } from './ExcelTransfer'
import useExcelTransfer from './useExcelTransfer'
import ErrorState from '../../components/ErrorState'

/**
 * Listado de tipos de insumo (supplyTypes/List.js de la web) con el patrón móvil: buscador y orden, fichas
 * Todos/Activos, una tarjeta por registro (al tocarla se abre la hoja con Editar, Gestionar insumos,
 * Configuraciones, Descargar/Cargar información en Excel y Desactivar/Activar) y botón flotante "+" para agregar.
 */
const PERM = 'typification.supply_types.'

const SORTS = [
  { column: 'id', label: 'ID' },
  { column: 'name', label: 'Nombre' },
  { column: 'description', label: 'Descripción' },
]

const FILTERS = [
  { value: true, label: 'Todos' },
  { value: false, label: 'Activos' },
]

const PARAGRAPHS = { fabric: 'Tela', roll: 'Rollo' }

const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 110 + NAV_SPACE, gap: 12 },
  toolbar: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' }, // arriba: el aviso del buscador no baja los botones
  sortButton: { width: 50, height: 50, borderRadius: radius.input, alignItems: 'center', justifyContent: 'center', backgroundColor: t.surface, borderWidth: 1, borderColor: t.border },
  count: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, backgroundColor: t.surface, borderRadius: radius.card, padding: 14, ...cardShadow },
  rowInactive: { opacity: 0.6 },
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

const SupplyTypeList = () => {
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const { can } = useAuth()
  const [sortMenu, setSortMenu] = useState(false)
  const [selected, setSelected] = useState(null)

  const fetcher = useCallback((params) => supplyTypesService.all({ ...params, without_supplies: true }), [])
  const list = useCrudList(fetcher, 'supply_types')
  const { params, rows, pagination, loading, refreshing } = list
  const excel = useExcelTransfer(list.reload)

  usePageAction('Listar Tipos de Insumo')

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
      title: `${active ? 'Desactivar' : 'Activar'} Tipo de Insumo`,
      message: `Estás a punto de ${verb} el tipo de insumo`,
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
      await (active ? supplyTypesService.remove(row.id) : supplyTypesService.restore(row.id))
      toast.success(`Tipo de insumo ${active ? 'desactivado' : 'activado'} con éxito`)
      list.reload()
    } catch (error) {
      toast.error(error?.error?.message ?? error?.message ?? 'No se pudo completar la acción')
    }
  }

  // Las mismas acciones y permisos que los botones de la fila en la web; el Excel pide además el permiso de la ruta
  const actionsFor = (row) => {
    const inactive = !!row.deleted_at
    const settings = row.settings ?? {}
    const canManage = !inactive && can(`${PERM}find`) && can(`${PERM}update`)
    return [
      { icon: 'clock', label: 'Ver historial de cambios', disabled: !row.has_audits || !can('typification.supply_types.audit'), onPress: () => open(router, '/audit_timeline', { path: '/typification/supply_types', permission: 'typification.supply_types.audit', id: row.id, title: row.name }) },
      { icon: 'edit-2', label: 'Editar', disabled: !canManage, onPress: () => open(router, '/supply_types/edit', { id: row.id }) },
      {
        icon: 'package',
        label: 'Gestionar insumos',
        disabled: !settings.has_supplies || !can(`${PERM}supplies.all`),
        onPress: () => open(router, '/supply_types/supplies', { id: row.id, name: row.name }),
      },
      { icon: 'settings', label: 'Configuraciones', disabled: !can(`${PERM}settings`), onPress: () => open(router, '/supply_types/settings', { id: row.id }) },
      { icon: 'download', label: 'Descargar información (Excel)', disabled: !canManage || !can(`${PERM}supplies.export`), onPress: () => excel.download(row) },
      { icon: 'upload', label: 'Cargar información (Excel)', disabled: !canManage || !can(`${PERM}supplies.import`), onPress: () => excel.upload(row) },
      inactive
        ? { icon: 'rotate-ccw', label: 'Activar tipo de insumo', success: true, disabled: !can(`${PERM}restore`), onPress: () => toggleActive(row) }
        : { icon: 'trash-2', label: 'Desactivar tipo de insumo', danger: true, disabled: !can(`${PERM}delete`), onPress: () => toggleActive(row) },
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
            <SearchInput placeholder="Buscar tipo de insumo..." onSearch={list.setSearch} />
          </View>
          <Pressable style={styles.sortButton} onPress={() => setSortMenu(true)} accessibilityLabel="Ordenar">
            <Feather name="sliders" size={20} color={theme.gray700} />
          </Pressable>
        </View>

        <FilterChips options={FILTERS} value={params.with_trashed} onChange={list.setTrashed} />
        {!loading ? (
          <Text style={styles.count}>
            {pagination.total} {pagination.total === 1 ? 'registro' : 'registros'} · orden por {activeSort.label.toLowerCase()} {params.dir === 'asc' ? '↑' : '↓'}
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
            const settings = row.settings ?? {}
            return (
              <Pressable key={row.id} style={[styles.row, inactive && styles.rowInactive]} onPress={() => setSelected(row)}>
                <View style={styles.badge}>
                  <Feather name="box" size={20} color={theme.navyText} />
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
                  <View style={styles.pills}>
                    {settings.has_supplies ? <StatusPill label="Con insumos" tone="gray" /> : <StatusPill label="Sin insumos" tone="gray" />}
                    {settings.in_technical_sheet ? <StatusPill label="Ficha técnica" tone="success" /> : null}
                    {settings.in_production_order ? (
                      <StatusPill label={`Orden de producción${PARAGRAPHS[settings.paragraph] ? ` · ${PARAGRAPHS[settings.paragraph]}` : ''}`} tone="info" />
                    ) : null}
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

        <Pagination current={pagination.current_page} last={pagination.total_pages} perPage={params.per_page} total={pagination.total} onPage={list.setPage} onPerPage={list.setPerPage} />
      </ScrollView>

      {can(`${PERM}store`) ? <Fab label="Agregar Tipo de Insumo" onPress={() => router.push('/supply_types/create')} /> : null}

      <ActionSheet
        visible={!!selected}
        onClose={() => setSelected(null)}
        title={selected?.name ?? ''}
        subtitle={`Tipo de insumo #${selected?.id ?? ''}`}
        actions={selected ? actionsFor(selected) : []}
      />

      <BusyOverlay busy={excel.busy} />
      <ImportReportModal report={excel.report} onClose={excel.closeReport} />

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

export default SupplyTypeList
