import { useCallback, useEffect, useRef, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native'
import Spinner from '../../../components/Spinner'
import { useFocusEffect, useRouter } from 'expo-router'
import { open } from '../../../navigation/params'
import Feather from '@expo/vector-icons/Feather'
import { useAuth } from '../../../context/AuthContext'
import { useConfirm } from '../../../context/ConfirmContext'
import { useToast } from '../../../context/ToastContext'
import { usePageAction } from '../../../context/ChromeContext'
import useCrudList from '../../../hooks/useCrudList'
import useListFilters from '../../../hooks/useListFilters'
import { suppliesService, supplyTypesService } from '../../../services/supplyTypes.service'
import { useStyles, useTheme } from '../../../theme/ThemeContext'
import { font } from '../../../theme/fonts'
import { cardShadow, radius, NAV_SPACE } from '../../../theme/layout'
import ActionSheet from '../../../components/ActionSheet'
import DropdownMenu, { MenuItem } from '../../../components/DropdownMenu'
import Fab from '../../../components/Fab'
import FilterSheet from '../../../components/FilterSheet'
import { ActiveFilters, FilterButton } from '../../../components/ListFilters'
import Pagination from '../../../components/Pagination'
import SearchInput from '../../../components/SearchInput'
import StatusPill from '../../../components/StatusPill'
import { listFields, supplyValue } from '../helpers'
import { fetchSupplyFilterOptions, supplyFilterFields } from './filters'
import { BusyOverlay, ImportReportModal } from '../ExcelTransfer'
import useExcelTransfer from '../useExcelTransfer'
import ErrorState from '../../../components/ErrorState'
import MoreDots from '../../../components/MoreDots'

/**
 * Listado de insumos de un tipo de insumo (supplyTypes/supplies/List.js de la web) con el patrón móvil. Además de
 * nombre y descripción, cada tarjeta muestra los campos que el tipo definió en "Configuraciones" (settings.form).
 * La descarga y carga de Excel (botón de la barra) usa el mismo flujo que la lista de tipos de insumo.
 *
 * @param {string|number} props.supplyTypeId
 * @param {string} [props.typeName] - Nombre del tipo de insumo (se muestra arriba del buscador)
 */
const PERM = 'supply_types.supplies.'

const SORTS = [
  { column: 'id', label: 'ID' },
  { column: 'name', label: 'Nombre' },
  { column: 'description', label: 'Descripción' },
]

const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 110 + NAV_SPACE, gap: 12 },
  parent: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: t.infoSoft, borderRadius: radius.input, padding: 12 },
  parentText: { flex: 1, fontFamily: font.poppinsSemi, fontSize: 13, color: t.navyText },
  toolbar: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' }, // arriba: el aviso del buscador no baja los botones
  sortButton: { width: 50, height: 50, borderRadius: radius.input, alignItems: 'center', justifyContent: 'center', backgroundColor: t.surface, borderWidth: 1, borderColor: t.border },
  // Con filtros y Excel son tres botones: se angostan para que el buscador conserve su espacio
  toolbarTight: { gap: 6 },
  buttonTight: { width: 44 },
  count: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, backgroundColor: t.surface, borderRadius: radius.card, padding: 14, ...cardShadow },
  rowInactive: { opacity: 0.6 },
  badge: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: t.infoSoft },
  badgeText: { fontFamily: font.montserratBold, fontSize: 16, color: t.navyText },
  body: { flex: 1, gap: 3 },
  name: { fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
  description: { fontFamily: font.inter, fontSize: 13, color: t.gray600 },
  extras: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 5 },
  extra: { backgroundColor: t.tertiaryBg, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  extraText: { fontFamily: font.inter, fontSize: 11, color: t.gray700 },
  extraLabel: { fontFamily: font.interSemi },
  side: { alignItems: 'flex-end', gap: 6 },
  idText: { fontFamily: font.interBold, fontSize: 11, color: t.textMuted },
  center: { alignItems: 'center', paddingVertical: 48, gap: 10 },
  centerText: { fontFamily: font.montserratBold, fontSize: 11, letterSpacing: 1.5, color: t.gray500 },
  emptyText: { fontFamily: font.inter, fontSize: 14, color: t.textMuted },
})

const SupplyList = ({ supplyTypeId, typeName }) => {
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const { can } = useAuth()
  const [sortMenu, setSortMenu] = useState(false)
  const [selected, setSelected] = useState(null)
  const [supplyType, setSupplyType] = useState(null)
  const [models, setModels] = useState({})
  const [excelSheet, setExcelSheet] = useState(false)

  const fetcher = useCallback((params) => suppliesService.all(params, supplyTypeId), [supplyTypeId])
  const list = useCrudList(fetcher, 'supplies')
  const { params, rows, pagination, loading, refreshing } = list
  const filterFields = supplyFilterFields(supplyType)
  const filters = useListFilters({ list, fields: filterFields, fetchOptions: (key) => fetchSupplyFilterOptions(key, supplyType, models) })
  const excel = useExcelTransfer(list.reload)

  usePageAction('Listar Insumos')

  // Se necesita el formulario del tipo para saber qué campos mostrar en cada tarjeta
  useEffect(() => {
    let active = true
    supplyTypesService
      .find(supplyTypeId)
      .then((response) => {
        if (!active) return
        setSupplyType(response.data?.supply_type ?? null)
        setModels(response.data?.model_types ?? {})
      })
      .catch((error) => active && toast.error(error?.error?.message ?? error?.message ?? 'No se pudo cargar el tipo de insumo'))
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supplyTypeId])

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

  const toggleActive = async (row) => {
    const active = !row.deleted_at
    const verb = active ? 'desactivar' : 'activar'
    const ok = await confirm({
      icon: 'warning',
      title: `${active ? 'Desactivar' : 'Activar'} Insumo`,
      message: `Estás a punto de ${verb} el insumo`,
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
      await (active ? suppliesService.remove(row.id) : suppliesService.restore(row.id))
      toast.success(`Insumo ${active ? 'desactivado' : 'activado'} con éxito`)
      list.reload()
    } catch (error) {
      toast.error(error?.error?.message ?? error?.message ?? 'No se pudo completar la acción')
    }
  }

  // Ruta fija: el tipo de insumo viaja en memoria como `id` y el insumo como `childId`
  const base = '/supply_types/supplies'

  const actionsFor = (row) => {
    const inactive = !!row.deleted_at
    return [
      { icon: 'clock', label: 'Ver historial de cambios', disabled: !row.has_audits || !can('supply_types.supplies.audit'), onPress: () => open(router, '/audit_timeline', { path: '/typification/supply_types/supplies', permission: 'supply_types.supplies.audit', id: row.id, title: row.name }) },
      { icon: 'edit-2', label: 'Editar', disabled: inactive || !can(`${PERM}find`) || !can(`${PERM}update`), onPress: () => open(router, `${base}/edit`, { id: supplyTypeId, childId: row.id }) },
      inactive
        ? { icon: 'rotate-ccw', label: 'Activar insumo', success: true, disabled: !can(`${PERM}restore`), onPress: () => toggleActive(row) }
        : { icon: 'trash-2', label: 'Desactivar insumo', danger: true, disabled: !can(`${PERM}delete`), onPress: () => toggleActive(row) },
    ]
  }

  const activeSort = SORTS.find((item) => item.column === params.column) ?? SORTS[0]
  const fields = listFields(supplyType)
  const parentName = typeName ?? supplyType?.name
  const excelType = { id: supplyTypeId, name: parentName ?? 'Tipo de insumo' }
  const canExcel = can(`${PERM}export`) || can(`${PERM}import`)
  const canFilter = filterFields.length > 0
  const buttonStyle = [styles.sortButton, canFilter && canExcel && styles.buttonTight]

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={list.refresh} />}
      >
        {parentName ? (
          <View style={styles.parent}>
            <Feather name="corner-down-right" size={16} color={theme.navyText} />
            <Text style={styles.parentText} numberOfLines={1}>
              Tipo de insumo: {parentName}
            </Text>
          </View>
        ) : null}

        <View style={[styles.toolbar, canFilter && canExcel && styles.toolbarTight]}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <SearchInput placeholder="Buscar insumo..." onSearch={list.setSearch} />
          </View>
          {canFilter ? <FilterButton filters={filters} style={buttonStyle} /> : null}
          <Pressable style={buttonStyle} onPress={() => setSortMenu(true)} accessibilityLabel="Ordenar">
            <Feather name="sliders" size={20} color={theme.gray700} />
          </Pressable>
          {canExcel ? (
            <Pressable style={buttonStyle} onPress={() => setExcelSheet(true)} accessibilityLabel="Excel de insumos">
              <Feather name="file-text" size={20} color={theme.gray700} />
            </Pressable>
          ) : null}
        </View>
        <ActiveFilters filters={filters} />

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
            return (
              <Pressable key={row.id} style={[styles.row, inactive && styles.rowInactive]} onPress={() => setSelected(row)}>
                <View style={styles.badge}>
                  <Feather name="package" size={20} color={theme.navyText} />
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
                  {fields.length ? (
                    <View style={styles.extras}>
                      {fields.map((field) => (
                        <View key={field.id} style={styles.extra}>
                          <Text style={styles.extraText}>
                            <Text style={styles.extraLabel}>{field.label}: </Text>
                            {supplyValue(field, row)}
                          </Text>
                        </View>
                      ))}
                    </View>
                  ) : null}
                </View>
                <View style={styles.side}>
                  <Text style={styles.idText}>#{row.id}</Text>
                  {inactive ? <StatusPill label="Inactivo" tone="danger" /> : <MoreDots />}
                </View>
              </Pressable>
            )
          })
        )}

        <Pagination current={pagination.current_page} last={pagination.total_pages} perPage={params.per_page} total={pagination.total} onPage={list.setPage} onPerPage={list.setPerPage} />
      </ScrollView>

      {can(`${PERM}store`) ? <Fab label="Agregar Insumo" onPress={() => open(router, `${base}/create`, { id: supplyTypeId })} /> : null}

      <ActionSheet visible={!!selected} onClose={() => setSelected(null)} title={selected?.name ?? ''} subtitle={`Insumo #${selected?.id ?? ''}`} actions={selected ? actionsFor(selected) : []} />

      <ActionSheet
        visible={excelSheet}
        onClose={() => setExcelSheet(false)}
        title="Excel de insumos"
        subtitle={excelType.name}
        actions={[
          { icon: 'download', label: 'Descargar información (Excel)', disabled: !can(`${PERM}export`), onPress: () => excel.download(excelType) },
          { icon: 'upload', label: 'Cargar información (Excel)', disabled: !can(`${PERM}import`), onPress: () => excel.upload(excelType) },
        ]}
      />

      <FilterSheet title="Filtrar Insumos" filters={filters} />

      <BusyOverlay busy={excel.busy} />
      <ImportReportModal report={excel.report} onClose={excel.closeReport} onDownload={excel.downloadReport} />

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

export default SupplyList
