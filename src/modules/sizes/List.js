import { useCallback, useRef, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Feather from '@expo/vector-icons/Feather'
import { useAuth } from '../../context/AuthContext'
import { useConfirm } from '../../context/ConfirmContext'
import { useToast } from '../../context/ToastContext'
import { usePageAction } from '../../context/ChromeContext'
import SizesService from '../../services/sizes.service'
import useCrudList from '../../hooks/useCrudList'
import { getPath } from '../../modules/catalogs'
import { open } from '../../navigation/params'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius, size, NAV_SPACE, navInsetOf } from '../../theme/layout'
import ActionSheet from '../../components/ActionSheet'
import DropdownMenu, { MenuItem } from '../../components/DropdownMenu'
import ErrorState from '../../components/ErrorState'
import EmptyState from '../../components/EmptyState'
import Fab from '../../components/Fab'
import FilterChips from '../../components/FilterChips'
import Pagination from '../../components/Pagination'
import PressableScale from '../../components/PressableScale'
import Reveal from '../../components/Reveal'
import SearchInput from '../../components/SearchInput'
import StatusPill from '../../components/StatusPill'
import Spinner from '../../components/Spinner'
import MoreDots from '../../components/MoreDots'

/**
 * Listado de tallas (List.js de la web) con el patrón móvil: buscador y orden arriba, una tarjeta por registro
 * (al tocarla se abre la hoja de acciones) y paginación del servidor, con botón flotante "+" para agregar.
 */
const BASE_PATH = '/sizes'
const PERM = 'sizes.'
const SORTS = [{ column: 'id', label: 'ID' }, { column: 'name', label: 'Nombre' }, { column: 'description', label: 'Descripción' }]
const EXTRAS = [
  { key: 'settings.code', label: 'Código', type: 'text', upper: true, icon: 'hash', required: true, placeholder: '04, XXS, U' },
  { key: 'settings.finished_product', label: 'Producto terminado', type: 'switch', icon: 'check-square' },
]

const makeStyles = (t) => ({
  // Relleno inferior: menú + botón flotante + aire, para que el "+" no tape la última tarjeta ni la paginación
  scroll: { paddingHorizontal: 12, paddingBottom: 130 + NAV_SPACE, gap: 12 },
  toolbar: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' }, // arriba: el aviso del buscador no baja los botones
  sortButton: {
    width: size.input,
    height: size.input,
    borderRadius: radius.button,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: t.surface,
    borderWidth: 1.5,
    borderColor: t.border,
  },
  count: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: t.surface, borderRadius: radius.card, padding: 14, ...cardShadow },
  rowInactive: { opacity: 0.6 },
  badge: { width: size.iconBox, height: size.iconBox, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, gap: 2 },
  name: { fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
  description: { fontFamily: font.inter, fontSize: 13, color: t.gray600 },
  extras: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  extra: { backgroundColor: t.surfaceAlt, borderWidth: 1, borderColor: t.border, borderRadius: radius.xs, paddingHorizontal: 8, paddingVertical: 3 },
  extraText: { fontFamily: font.inter, fontSize: 11, color: t.gray700 },
  side: { alignItems: 'flex-end', gap: 6 },
  idText: { fontFamily: font.interBold, fontSize: 11, color: t.textMuted },
  center: { alignItems: 'center', paddingVertical: 48, gap: 10 },
  centerText: { fontFamily: font.montserratBold, fontSize: 11, letterSpacing: 1.5, color: t.gray500 },
})

const formatValue = (field, value) => {
  if (field.format) return field.format(value)
  if (value === null || value === undefined || value === '') return '—'
  if (field.type === 'switch') return value ? 'Sí' : 'No'
  return String(value)
}

const SizesList = () => {
  const insets = useSafeAreaInsets()
  const scrollRef = useRef(null)
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const { can } = useAuth()
  const [sortMenu, setSortMenu] = useState(false)
  const [selected, setSelected] = useState(null)

  const fetcher = useCallback((params) => SizesService.all(params), [])
  // Como la web: el listado abre mostrando solo producto terminado y se puede quitar el filtro
  const [finishedOnly, setFinishedOnly] = useState(true)
  const list = useCrudList(fetcher, 'sizes', finishedOnly ? { is_finished_product: true } : undefined)
  const { params, rows, pagination, loading, refreshing } = list

  usePageAction('Listar Tallas')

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
      title: `${active ? 'Desactivar' : 'Activar'} Talla`,
      message: `Estás a punto de ${verb} la talla`,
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
      await (active ? SizesService.remove(row.id) : SizesService.restore(row.id))
      toast.success(`Talla ${active ? 'desactivad' : 'activad'}a con éxito`)
      list.reload()
    } catch (error) {
      toast.error(error?.error?.message ?? 'No se pudo completar la acción')
    }
  }

  // Rutas sin ids (ver navigation/params.js)
  const paramsFor = (row) => ({ id: row.id })
  // Al cambiar de página la lista vuelve arriba (antes quedaba el desplazamiento al final)
  const changePage = (page) => {
    scrollRef.current?.scrollTo?.({ y: 0, animated: false })
    list.setPage(page)
  }
  const changePerPage = (perPage) => {
    scrollRef.current?.scrollTo?.({ y: 0, animated: false })
    list.setPerPage(perPage)
  }
  // Con el error de carga a pantalla completa no se muestran el conteo ni la paginación ("0 registros · 0 en total")
  const failed = !loading && !!list.error && rows.length === 0

  const actionsFor = (row) => {
    const inactive = !!row.deleted_at
    const actions = [
      {
        // AuditTimelineButton de la web: GET /sizes/audit/{id}; solo si el registro tiene cambios y con el permiso audit
        icon: 'clock',
        label: 'Ver historial de cambios',
        disabled: !row.has_audits || !can(`${PERM}audit`),
        onPress: () => open(router, '/audit_timeline', { path: '/sizes', permission: `${PERM}audit`, id: row.id, title: row.name }),
      },
    ]
    actions.push({
      icon: 'edit-2',
      label: 'Editar',
      disabled: inactive || !can(`${PERM}find`) || !can(`${PERM}update`),
      onPress: () => open(router, `${BASE_PATH}/edit`, paramsFor(row)),
    })
    actions.push(
      inactive
        ? { icon: 'rotate-ccw', label: 'Activar talla', success: true, disabled: !can(`${PERM}restore`), onPress: () => toggleActive(row) }
        : { icon: 'trash-2', label: 'Desactivar talla', danger: true, disabled: !can(`${PERM}delete`), onPress: () => toggleActive(row) },
    )
    return actions
  }

  const activeSort = SORTS.find((item) => item.column === params.column) ?? SORTS[0]

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[styles.scroll, { paddingBottom: 130 + NAV_SPACE + navInsetOf(insets) }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={list.refresh} />}
      >
        <View style={styles.toolbar}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <SearchInput placeholder={'Buscar talla...'} onSearch={list.setSearch} />
          </View>
          {can('sizes.settings') ? (
            <Pressable style={styles.sortButton} onPress={() => open(router, `${BASE_PATH}/settings`)} accessibilityLabel="Configurar">
              <Feather name="settings" size={20} color={theme.gray700} />
            </Pressable>
          ) : null}
          <Pressable style={styles.sortButton} onPress={() => setSortMenu(true)} accessibilityLabel="Ordenar">
            <Feather name="sliders" size={20} color={theme.gray700} />
          </Pressable>
        </View>

        <FilterChips
          options={[
            { value: true, label: 'Solo producto terminado', icon: 'check-square' },
            { value: false, label: 'Todas' },
          ]}
          value={finishedOnly}
          onChange={(next) => {
            if (next === finishedOnly) return
            setFinishedOnly(next)
            list.setPage(1)
          }}
        />

        {!loading && !failed ? (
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
          <EmptyState
            title="No hay datos para mostrar"
            text="Prueba con otra búsqueda o agrega una nueva talla."
          />
        ) : (
          rows.map((row, index) => {
            const inactive = !!row.deleted_at
            const extras = EXTRAS
            return (
              <Reveal key={row.id} index={index}>
                <PressableScale scaleTo={0.975} style={[styles.row, inactive && styles.rowInactive]} onPress={() => setSelected(row)} accessibilityRole="button">
                  <View style={[styles.badge, { backgroundColor: theme.navy }]}>
                    <Feather name="maximize" size={22} color={theme.onBrand} />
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
                    {extras.length ? (
                      <View style={styles.extras}>
                        {extras.map((field) => (
                          <View key={field.key} style={styles.extra}>
                            <Text style={styles.extraText}>
                              {field.label}: {formatValue(field, getPath(row, field.listPath ?? field.key))}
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
                </PressableScale>
              </Reveal>
            )
          })
        )}

        {failed ? null : (
          <Pagination current={pagination.current_page} last={pagination.total_pages} perPage={params.per_page} total={pagination.total} onPage={changePage} onPerPage={changePerPage} />
        )}
      </ScrollView>

      {can(`${PERM}store`) ? <Fab label="Agregar Talla" onPress={() => open(router, `${BASE_PATH}/create`, {})} /> : null}

      <ActionSheet
        visible={!!selected}
        onClose={() => setSelected(null)}
        title={selected?.name ?? ''}
        subtitle={`Talla #${selected?.id ?? ''}`}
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

export default SizesList
