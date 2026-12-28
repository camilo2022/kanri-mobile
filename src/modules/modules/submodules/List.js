import { useCallback, useRef, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Feather from '@expo/vector-icons/Feather'
import { useAuth } from '../../../context/AuthContext'
import { useConfirm } from '../../../context/ConfirmContext'
import { useToast } from '../../../context/ToastContext'
import { usePageAction } from '../../../context/ChromeContext'
import SubmodulesService from '../../../services/submodules.service'
import useCrudList from '../../../hooks/useCrudList'
import { getPath } from '../../../modules/catalogs'
import { open } from '../../../navigation/params'
import { useStyles, useTheme } from '../../../theme/ThemeContext'
import { font } from '../../../theme/fonts'
import { cardShadow, radius, size, NAV_SPACE, navInsetOf } from '../../../theme/layout'
import { tintFor } from '../../../theme/tints'
import ActionSheet from '../../../components/ActionSheet'
import DropdownMenu, { MenuItem } from '../../../components/DropdownMenu'
import ErrorState from '../../../components/ErrorState'
import EmptyState from '../../../components/EmptyState'
import Fab from '../../../components/Fab'
import NavIcon from '../../../components/NavIcon'
import Pagination from '../../../components/Pagination'
import PressableScale from '../../../components/PressableScale'
import Reveal from '../../../components/Reveal'
import SearchInput from '../../../components/SearchInput'
import StatusPill from '../../../components/StatusPill'
import Spinner from '../../../components/Spinner'
import MoreDots from '../../../components/MoreDots'

/**
 * Listado de submódulos (List.js de la web) con el patrón móvil: buscador y orden arriba, una tarjeta por registro
 * (al tocarla se abre la hoja de acciones) y paginación del servidor, con botón flotante "+" para agregar.
 *
 * @param {string|number} props.parentId - Id del registro padre (Módulo)
 * @param {string} [props.parentName] - Nombre del padre: viaja al formulario para mostrar a qué registro pertenece
 * @param {string} [props.subtitle] - Texto bajo el encabezado (nombre del padre)
 */
const BASE_PATH = '/modules/children'
const PERM = 'navegation.modules.submodules.'
const SORTS = [{ column: 'id', label: 'ID' }, { column: 'name', label: 'Nombre' }]
const EXTRAS = [
  { key: 'url', label: 'URL', type: 'text', icon: 'link', required: true, placeholder: 'areas', slash: true },
  { key: 'permission_id', label: 'Permiso', type: 'select', icon: 'lock', required: true, options: { url: '/authorization/roles/all', listKey: 'roles', flatten: 'permissions', label: (permission) => `${permission.title ?? permission.name} (${permission.name})` }, listPath: 'permission.title' },
]

const makeStyles = (t) => ({
  // Relleno inferior: menú + botón flotante + aire, para que el "+" no tape la última tarjeta ni la paginación
  scroll: { paddingHorizontal: 12, paddingBottom: 130 + NAV_SPACE, gap: 12 },
  parent: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: t.tints.blue.bg, borderRadius: radius.input, padding: 12 },
  parentText: { flex: 1, fontFamily: font.poppinsSemi, fontSize: 13, color: t.tints.blue.fg },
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
  badgeText: { fontFamily: font.montserratBold, fontSize: 16 },
  body: { flex: 1, gap: 2 },
  name: { fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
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
  if (field.type === 'select' && typeof value === 'object') return value?.title ?? value?.name ?? '—'
  return String(value)
}

const SubmodulesList = ({ parentId, parentName, subtitle }) => {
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

  const fetcher = useCallback((params) => SubmodulesService.all(params, parentId), [parentId])
  const list = useCrudList(fetcher, 'submodules', undefined)
  const { params, rows, pagination, loading, refreshing } = list

  usePageAction('Listar Submódulos')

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
      title: `${active ? 'Desactivar' : 'Activar'} Submódulo`,
      message: `Estás a punto de ${verb} el submódulo`,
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
      await (active ? SubmodulesService.remove(row.id) : SubmodulesService.restore(row.id))
      toast.success(`Submódulo ${active ? 'desactivad' : 'activad'}o con éxito`)
      list.reload()
    } catch (error) {
      // El 422 de desactivar o activar trae el motivo en errors.id
      toast.error(error?.errors?.id?.[0] ?? error?.error?.message ?? error?.message ?? 'No se pudo completar la acción')
    }
  }

  // Rutas sin ids (ver navigation/params.js): `id` es el padre y `childId` el registro
  const paramsFor = (row) => ({ id: parentId, childId: row.id, name: parentName })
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
        // AuditTimelineButton de la web: GET /navegation/modules/submodules/audit/{id}; solo si el registro tiene cambios y con el permiso audit
        icon: 'clock',
        label: 'Ver historial de cambios',
        disabled: !row.has_audits || !can(`${PERM}audit`),
        onPress: () => open(router, '/audit_timeline', { path: '/navegation/modules/submodules', permission: `${PERM}audit`, id: row.id, title: row.name }),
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
        ? { icon: 'rotate-ccw', label: 'Activar submódulo', success: true, disabled: !can(`${PERM}restore`), onPress: () => toggleActive(row) }
        : { icon: 'trash-2', label: 'Desactivar submódulo', danger: true, disabled: !can(`${PERM}delete`), onPress: () => toggleActive(row) },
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
        {subtitle ? (
          <View style={styles.parent}>
            <Feather name="corner-down-right" size={16} color={theme.navyText} />
            <Text style={styles.parentText}>{subtitle}</Text>
          </View>
        ) : null}

        <View style={styles.toolbar}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <SearchInput placeholder={'Buscar submódulo...'} onSearch={list.setSearch} />
          </View>
          <Pressable style={styles.sortButton} onPress={() => setSortMenu(true)} accessibilityLabel="Ordenar">
            <Feather name="sliders" size={20} color={theme.gray700} />
          </Pressable>
        </View>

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
            text="Prueba con otra búsqueda o agrega un nuevo submódulo."
          />
        ) : (
          rows.map((row, index) => {
            const inactive = !!row.deleted_at
            // Cada registro lleva un tinte distinto (estable por su id), como las listas de las apps de referencia
            const tint = tintFor(theme, Number(row.id) || index)
            const extras = EXTRAS
            return (
              <Reveal key={row.id} index={index}>
                <PressableScale scaleTo={0.975} style={[styles.row, inactive && styles.rowInactive]} onPress={() => setSelected(row)} accessibilityRole="button">
                  <View style={[styles.badge, { backgroundColor: tint.bg }]}>
                    {row.icon ? (
                      <NavIcon name={row.icon} size={18} color={tint.fg} />
                    ) : (
                      <Text style={[styles.badgeText, { color: tint.fg }]}>
                        {String(row.name ?? '?')
                          .charAt(0)
                          .toUpperCase()}
                      </Text>
                    )}
                  </View>
                  <View style={styles.body}>
                    <Text style={styles.name} numberOfLines={2}>
                      {row.name}
                    </Text>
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

      {can(`${PERM}store`) ? <Fab label="Agregar Submódulo" onPress={() => open(router, `${BASE_PATH}/create`, { id: parentId, name: parentName })} /> : null}

      <ActionSheet
        visible={!!selected}
        onClose={() => setSelected(null)}
        title={selected?.name ?? ''}
        subtitle={`Submódulo #${selected?.id ?? ''}`}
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

export default SubmodulesList
