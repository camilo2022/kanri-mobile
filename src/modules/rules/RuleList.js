import { useCallback, useEffect, useRef, useState } from 'react'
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
import RulesService from '../../services/rules.service'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius, NAV_SPACE } from '../../theme/layout'
import { tintFor } from '../../theme/tints'
import ActionSheet from '../../components/ActionSheet'
import DropdownMenu, { MenuItem } from '../../components/DropdownMenu'
import Fab from '../../components/Fab'
import FilterChips from '../../components/FilterChips'
import Pagination from '../../components/Pagination'
import SearchInput from '../../components/SearchInput'
import StatusPill from '../../components/StatusPill'
import SpecificityMeter from './SpecificityMeter'
import { capacitiesFromSettings, dataGet, productFieldsOf, scopeFieldsOf } from './ruleModel'
import ErrorState from '../../components/ErrorState'

/**
 * Reglas de estándar (Rules > List.js de la web) en el patrón móvil: buscador, orden y configuración arriba, fichas
 * de filtro, una tarjeta por regla con sus campos, especificidad y capacidades (personas · tiempo). Al tocarla abre la hoja de
 * acciones (Editar, Desactivar / Activar). El botón "+" crea. Los permisos son los mismos de la web.
 */
const SORTS = [
  { column: 'id', label: 'ID' },
  { column: 'name', label: 'Nombre' },
  { column: 'created_at', label: 'Creación' },
  { column: 'updated_at', label: 'Actualización' },
]

const FILTERS = [
  { value: true, label: 'Todas' },
  { value: false, label: 'Activas' },
]

const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 110 + NAV_SPACE, gap: 12 },
  toolbar: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' }, // arriba: el aviso del buscador no baja los botones
  iconButton: { width: 50, height: 50, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: t.surface, borderWidth: 1, borderColor: t.border },
  count: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  card: { gap: 12, backgroundColor: t.surface, borderRadius: radius.card, padding: 14, ...cardShadow },
  cardInactive: { opacity: 0.6 },
  head: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  name: { flex: 1, fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
  idText: { fontFamily: font.interBold, fontSize: 11, color: t.textMuted, marginTop: 3 },
  fields: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  field: { width: '31%', gap: 2 },
  fieldLabel: { fontFamily: font.interSemi, fontSize: 10, letterSpacing: 0.5, color: t.gray500, textTransform: 'uppercase' },
  fieldValue: { fontFamily: font.inter, fontSize: 13, color: t.gray800 },
  footer: { gap: 10 },
  sectionLabel: { fontFamily: font.interSemi, fontSize: 10, letterSpacing: 0.5, color: t.gray500, textTransform: 'uppercase', marginBottom: 6 },
  // Cuatro capacidades por fila; si hay más, siguen en la fila de abajo
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { width: '23.5%', alignItems: 'center', gap: 2, borderRadius: radius.input, paddingVertical: 6, paddingHorizontal: 4 },
  chipTop: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  chipIcon: { width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: t.surface },
  chipText: { fontFamily: font.interSemi, fontSize: 11 },
  chipStrong: { fontFamily: font.montserratBold, fontSize: 13 },
  center: { alignItems: 'center', paddingVertical: 48, gap: 10 },
  centerText: { fontFamily: font.montserratBold, fontSize: 11, letterSpacing: 1.5, color: t.gray500 },
  emptyText: { fontFamily: font.inter, fontSize: 14, color: t.textMuted },
})

/**
 * Ficha de una capacidad de la regla: personas en un circulito y el tiempo de ciclo ("2 · 90 seg"). Cada capacidad
 * lleva el mismo tinte que su tarjeta en el formulario (por posición).
 */
const CapacityChip = ({ capacity, index }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const tint = tintFor(theme, index)
  return (
    <View
      style={[styles.chip, { backgroundColor: tint.bg }]}
      accessibilityLabel={`${capacity.people} ${Number(capacity.people) === 1 ? 'persona' : 'personas'}, ${capacity.time} ${capacity.time_unit}`}
    >
      <View style={styles.chipTop}>
        <View style={styles.chipIcon}>
          <Feather name="users" size={11} color={tint.fg} />
        </View>
        <Text style={[styles.chipStrong, { color: tint.fg }]}>{capacity.people}</Text>
      </View>
      <Text style={[styles.chipText, { color: tint.fg }]} numberOfLines={1}>
        {capacity.time} {capacity.time_unit}
      </Text>
    </View>
  )
}

const RuleList = () => {
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const { can } = useAuth()
  const [sortMenu, setSortMenu] = useState(false)
  const [selected, setSelected] = useState(null)
  const [meta, setMeta] = useState({ item: null, models: null })

  // La respuesta trae también el ítem (pesos) y los campos: se guardan junto con las filas
  const fetchRules = useCallback(async (params) => {
    const response = await RulesService.all(params)
    setMeta({ item: response.data?.item ?? null, models: response.data?.model_types ?? {} })
    return response
  }, [])
  const list = useCrudList(fetchRules, 'rules')
  const { params, rows, pagination, loading, refreshing } = list

  usePageAction('Listar Reglas')

  // Al volver de crear, editar o configurar, se refresca el listado con los filtros actuales
  const reloadRef = useRef(list.reload)
  useEffect(() => {
    reloadRef.current = list.reload
  })
  const firstFocus = useRef(true)
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false
        return
      }
      reloadRef.current()
    }, []),
  )

  const models = meta.models ?? {}
  const scopeFields = scopeFieldsOf(meta.item, models)
  const productFields = productFieldsOf(meta.item, models)
  const tableFields = [...scopeFields, ...productFields]

  const toggleActive = async (row) => {
    const active = !row.deleted_at
    const verb = active ? 'desactivar' : 'activar'
    const ok = await confirm({
      icon: 'warning',
      title: `${active ? 'Desactivar' : 'Activar'} Regla`,
      message: `Estás a punto de ${verb} la regla`,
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
      await (active ? RulesService.remove(row.id) : RulesService.restore(row.id))
      toast.success(`Regla ${active ? 'desactivada' : 'activada'} con éxito`)
      list.reload()
    } catch (error) {
      toast.error(error?.error?.message ?? 'No se pudo completar la acción')
    }
  }

  // Mismas acciones y permisos que la tabla de la web (editar exige rules.find además de rules.update)
  const actionsFor = (row) => {
    const inactive = !!row.deleted_at
    return [
      { icon: 'clock', label: 'Ver historial de cambios', disabled: !row.has_audits || !can('rules.audit'), onPress: () => open(router, '/audit_timeline', { path: '/rules', permission: 'rules.audit', id: row.id, title: row.name }) },
      {
        icon: 'edit-2',
        label: 'Editar',
        disabled: inactive || !can('rules.find') || !can('rules.update'),
        onPress: () => open(router, '/rules/edit', { id: row.id }),
      },
      inactive
        ? { icon: 'rotate-ccw', label: 'Activar regla', success: true, disabled: !can('rules.restore'), onPress: () => toggleActive(row) }
        : { icon: 'trash-2', label: 'Desactivar regla', danger: true, disabled: !can('rules.delete'), onPress: () => toggleActive(row) },
    ]
  }

  const activeSort = SORTS.find((item) => item.column === params.column) ?? SORTS[0]
  const loadingAll = loading || !meta.models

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
            <SearchInput placeholder="Buscar regla..." onSearch={list.setSearch} />
          </View>
          {can('rules.setting') ? (
            <Pressable style={styles.iconButton} onPress={() => router.push('/rules/config')} accessibilityLabel="Configurar">
              <Feather name="settings" size={20} color={theme.gray700} />
            </Pressable>
          ) : null}
          <Pressable style={styles.iconButton} onPress={() => setSortMenu(true)} accessibilityLabel="Ordenar">
            <Feather name="sliders" size={20} color={theme.gray700} />
          </Pressable>
        </View>

        <FilterChips options={FILTERS} value={params.with_trashed} onChange={list.setTrashed} />
        {!loadingAll ? (
          <Text style={styles.count}>
            {pagination.total} {pagination.total === 1 ? 'regla' : 'reglas'} · orden por {activeSort.label.toLowerCase()}{' '}
            {params.dir === 'asc' ? '↑' : '↓'}
          </Text>
        ) : null}

        {loadingAll ? (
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
              <Pressable key={row.id} style={[styles.card, inactive && styles.cardInactive]} onPress={() => setSelected(row)}>
                <View style={styles.head}>
                  <Text style={styles.name} numberOfLines={3}>
                    {row.name || '-'}
                  </Text>
                  <Text style={styles.idText}>#{row.id}</Text>
                </View>

                <View style={styles.fields}>
                  {/* Solo los datos que la regla tiene: una regla general no muestra marca, grupo, etc. vacíos */}
                  {tableFields
                    .map((field) => ({ field, value: dataGet(field.option, row[field.key], '') }))
                    .filter(({ value }) => value !== '' && value !== null && value !== undefined)
                    .map(({ field, value }) => (
                      <View key={field.key} style={styles.field}>
                        <Text style={styles.fieldLabel} numberOfLines={1}>
                          {field.label}
                        </Text>
                        <Text style={styles.fieldValue} numberOfLines={2}>
                          {value}
                        </Text>
                      </View>
                    ))}
                </View>

                <View style={styles.footer}>
                  <View>
                    <Text style={styles.sectionLabel}>Nivel de especificidad</Text>
                    <SpecificityMeter fields={productFields} rule={row} />
                  </View>
                  {/* Una ficha por capacidad: personas y tiempo (como la columna capacidades de la web), cuatro por fila */}
                  <View style={styles.chips}>
                    {capacitiesFromSettings(row.settings).map((capacity, index) => (
                      <CapacityChip key={`${capacity.people}-${index}`} capacity={capacity} index={index} />
                    ))}
                  </View>
                </View>

                {inactive ? <StatusPill label="Inactivo" tone="danger" /> : null}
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

      {can('rules.store') ? <Fab label="Agregar Regla" onPress={() => router.push('/rules/create')} /> : null}

      <ActionSheet
        visible={!!selected}
        onClose={() => setSelected(null)}
        title={selected?.name ?? ''}
        subtitle={`Regla #${selected?.id ?? ''}`}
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

export default RuleList
