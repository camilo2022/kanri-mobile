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
import SupplierTypesService from '../../services/supplier_types.service'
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
import ErrorState from '../../components/ErrorState'

/**
 * Listado de tipos de proveedor (SupplierTypes > List.js de la web) con el patrón móvil. Cada tarjeta muestra el
 * nombre, la descripción y, como etiquetas, qué pide ese tipo a sus proveedores (persona, cuenta bancaria, orden de
 * producción). Al tocarla se abre la hoja de acciones: Editar, Gestionar proveedores, Desactivar / Activar.
 */
const PERM = 'typification.supplier_types.'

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
  badge: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: t.infoSoft },
  body: { flex: 1, gap: 2 },
  name: { fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
  description: { fontFamily: font.inter, fontSize: 13, color: t.gray600 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  side: { alignItems: 'flex-end', gap: 6 },
  idText: { fontFamily: font.interBold, fontSize: 11, color: t.textMuted },
  center: { alignItems: 'center', paddingVertical: 48, gap: 10 },
  centerText: { fontFamily: font.montserratBold, fontSize: 11, letterSpacing: 1.5, color: t.gray500 },
  emptyText: { fontFamily: font.inter, fontSize: 14, color: t.textMuted },
})

const SupplierTypeList = () => {
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const { can } = useAuth()
  const [sortMenu, setSortMenu] = useState(false)
  const [selected, setSelected] = useState(null)
  const fetcher = useCallback((params) => SupplierTypesService.all(params), [])
  const list = useCrudList(fetcher, 'supplier_types')
  const { params, rows, pagination, loading, refreshing } = list

  usePageAction('Listar Tipos de Proveedores')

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
      title: `${active ? 'Desactivar' : 'Activar'} Tipo de Proveedor`,
      message: `Estás a punto de ${verb} el tipo de proveedor`,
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
      await (active ? SupplierTypesService.remove(row.id) : SupplierTypesService.restore(row.id))
      toast.success(`Tipo de proveedor ${active ? 'desactivado' : 'activado'} con éxito`)
      list.reload()
    } catch (error) {
      toast.error(error?.error?.message ?? 'No se pudo completar la acción')
    }
  }

  // Mismas acciones y permisos que los botones de la tabla de la web
  const actionsFor = (row) => {
    const inactive = !!row.deleted_at
    return [
      { icon: 'clock', label: 'Ver historial de cambios', disabled: !row.has_audits || !can('typification.supplier_types.audit'), onPress: () => open(router, '/audit_timeline', { path: '/typification/supplier_types', permission: 'typification.supplier_types.audit', id: row.id, title: row.name }) },
      {
        icon: 'edit-2',
        label: 'Editar',
        disabled: inactive || !can(`${PERM}find`) || !can(`${PERM}update`),
        onPress: () => open(router, '/supplier_types/edit', { id: row.id }),
      },
      {
        icon: 'truck',
        label: 'Gestionar proveedores',
        disabled: !can(`${PERM}suppliers.all`),
        onPress: () => open(router, '/supplier_types/suppliers', { id: row.id, name: row.name }),
      },
      inactive
        ? { icon: 'rotate-ccw', label: 'Activar tipo de proveedor', success: true, disabled: !can(`${PERM}restore`), onPress: () => toggleActive(row) }
        : { icon: 'trash-2', label: 'Desactivar tipo de proveedor', danger: true, disabled: !can(`${PERM}delete`), onPress: () => toggleActive(row) },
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
            <SearchInput placeholder="Buscar tipo de proveedor..." onSearch={list.setSearch} />
          </View>
          <Pressable style={styles.sortButton} onPress={() => setSortMenu(true)} accessibilityLabel="Ordenar">
            <Feather name="sliders" size={20} color={theme.gray700} />
          </Pressable>
        </View>

        <FilterChips options={FILTERS} value={params.with_trashed} onChange={list.setTrashed} />
        {!loading ? (
          <Text style={styles.count}>
            {pagination.total} {pagination.total === 1 ? 'tipo' : 'tipos'} · orden por {activeSort.label.toLowerCase()}{' '}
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
            const settings = row.settings ?? {}
            return (
              <Pressable key={row.id} style={[styles.row, inactive && styles.rowInactive]} onPress={() => setSelected(row)}>
                <View style={styles.badge}>
                  <Feather name="truck" size={22} color={theme.navyText} />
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
                    {settings.has_person ? <StatusPill label="Persona" tone="info" /> : null}
                    {settings.has_account_bank ? <StatusPill label="Cuenta bancaria" tone="info" /> : null}
                    {settings.in_production_order ? <StatusPill label="Orden de producción" tone="warning" /> : null}
                    {!settings.has_person && !settings.has_account_bank && !settings.in_production_order ? (
                      <StatusPill label="Solo nombre y código" tone="gray" />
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

        <Pagination
          current={pagination.current_page}
          last={pagination.total_pages}
          perPage={params.per_page}
          total={pagination.total}
          onPage={list.setPage}
          onPerPage={list.setPerPage}
        />
      </ScrollView>

      {can(`${PERM}store`) ? <Fab label="Agregar Tipo de Proveedor" onPress={() => router.push('/supplier_types/create')} /> : null}

      <ActionSheet
        visible={!!selected}
        onClose={() => setSelected(null)}
        title={selected?.name ?? ''}
        subtitle={`Tipo de proveedor #${selected?.id ?? ''}`}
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

export default SupplierTypeList
