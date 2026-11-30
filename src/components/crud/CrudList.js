import { useCallback, useMemo, useRef, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Feather from '@expo/vector-icons/Feather'
import { useAuth } from '../../context/AuthContext'
import { useConfirm } from '../../context/ConfirmContext'
import { useToast } from '../../context/ToastContext'
import { usePageAction } from '../../context/ChromeContext'
import { createCrudService } from '../../services/crud.service'
import useCrudList from '../../hooks/useCrudList'
import { getPath } from '../../modules/catalogs'
import { open } from '../../navigation/params'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius, size, NAV_SPACE, navInsetOf } from '../../theme/layout'
import { tintFor } from '../../theme/tints'
import { flagEmoji } from '../../utils/countryFlag'
import ActionSheet from '../ActionSheet'
import DropdownMenu, { MenuItem } from '../DropdownMenu'
import ErrorState from '../ErrorState'
import EmptyState from '../EmptyState'
import Fab from '../Fab'
import NavIcon from '../NavIcon'
import Pagination from '../Pagination'
import PressableScale from '../PressableScale'
import Reveal from '../Reveal'
import SearchInput from '../SearchInput'
import StatusPill from '../StatusPill'
import Spinner from '../Spinner'

/**
 * Listado genérico de un catálogo (equivalente a las páginas List.js de la web) con el patrón móvil: buscador y
 * orden arriba, una tarjeta por registro (al tocarla se abre la hoja de acciones: Editar,
 * Desactivar/Activar, Visualizar, sub-catálogo), paginación del servidor y botón flotante "+" para agregar.
 *
 * @param {Object} config - Entrada de CATALOGS (o su `children`)
 * @param {string} basePath - Ruta de esta lista en la app ('/areas' o '/areas/3/children')
 * @param {string|number} [parentId] - Para sub-catálogos: id del registro padre
 * @param {Function} [onChildren] - (row) => void; agrega la acción del sub-catálogo a cada tarjeta
 * @param {string} [subtitle] - Texto extra bajo el encabezado (nombre del padre)
 * @param {string} [parentName] - Nombre del padre: viaja al formulario para mostrar a qué registro pertenece
 */
const SORTS = [
  { column: 'id', label: 'ID' },
  { column: 'name', label: 'Nombre' },
  { column: 'description', label: 'Descripción' },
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
  flag: { fontSize: 26, lineHeight: 32, textAlign: 'center' },
  badgeText: { fontFamily: font.montserratBold, fontSize: 16 },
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
  if (field.type === 'select' && typeof value === 'object') return value?.title ?? value?.name ?? '—'
  if (field.type === 'date') return String(value).slice(0, 10).split('-').reverse().join('/')
  return String(value)
}

const CrudList = ({ config, basePath, parentId, onChildren, subtitle, parentName }) => {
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

  const service = useMemo(() => createCrudService(config.base), [config.base])
  const fetcher = useCallback((params) => service.all(params, parentId), [service, parentId])
  const list = useCrudList(fetcher, config.listKey, undefined, config.initialSort)
  const { params, rows, pagination, loading, refreshing } = list

  usePageAction(`Listar ${config.title}`)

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

  const article = config.gender === 'f' ? 'la' : 'el'
  const singularLower = config.singular.toLowerCase()
  const done = config.gender === 'f' ? 'a' : 'o'

  const toggleActive = async (row) => {
    const active = !row.deleted_at
    const verb = active ? 'desactivar' : 'activar'
    const ok = await confirm({
      icon: 'warning',
      title: `${active ? 'Desactivar' : 'Activar'} ${config.singular}`,
      message: `Estás a punto de ${verb} ${article} ${singularLower}`,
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
      await (active ? service.remove(row.id) : service.restore(row.id))
      toast.success(`${config.singular} ${active ? 'desactivad' : 'activad'}${done} con éxito`)
      list.reload()
    } catch (error) {
      toast.error(error?.error?.message ?? 'No se pudo completar la acción')
    }
  }

  // Rutas sin ids (ver navigation/params.js): en un sub-catálogo, `id` es el padre y `childId` el registro
  const paramsFor = (row) => (parentId !== undefined ? { id: parentId, childId: row.id, name: parentName } : { id: row.id })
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
  // `settingsAction.params`: datos del registro que necesita la pantalla de configuración (países: su código ISO2)
  const settingsParamsFor = (row) => ({ ...paramsFor(row), ...Object.fromEntries((config.settingsAction?.params ?? []).map((key) => [key, row[key]])) })

  const actionsFor = (row) => {
    const inactive = !!row.deleted_at
    const actions = [
      {
        // AuditTimelineButton de la web: GET <base>/audit/{id}; solo si el registro tiene cambios y con el permiso audit
        icon: 'clock',
        label: 'Ver historial de cambios',
        disabled: !row.has_audits || !can(`${config.perm}audit`),
        onPress: () => open(router, '/audit_timeline', { path: config.base, permission: `${config.perm}audit`, id: row.id, title: row.name }),
      },
    ]
    // Los catálogos de solo lectura (países) no se editan
    if (!config.noEdit) {
      actions.push({
        icon: 'edit-2',
        label: 'Editar',
        disabled: inactive || !can(`${config.perm}find`) || !can(`${config.perm}update`),
        onPress: () => open(router, `${basePath}/edit`, paramsFor(row)),
      })
    }
    if (onChildren) {
      actions.push({
        icon: 'layers',
        label: config.children.label,
        // La web de módulos exige además find, store, update, delete y restore de los submódulos (`requires`)
        disabled: inactive || !['all', ...(config.children.requires ?? [])].every((perm) => can(`${config.children.perm}${perm}`)),
        onPress: () => onChildren(row),
      })
    }
    if (config.permissionsAction) {
      actions.push({
        icon: 'shield',
        label: 'Gestionar permisos',
        disabled: inactive || !['authorization.assign', 'authorization.remove'].every((perm) => can(`${config.perm}${perm}`)),
        onPress: () => open(router, `${basePath}/permissions`, paramsFor(row)),
      })
    }
    if (config.settingsAction && !config.settingsAction.global) {
      actions.push({
        icon: 'settings',
        label: config.settingsAction.label ?? 'Configurar',
        disabled: inactive || !can(config.settingsAction.perm),
        onPress: () => open(router, `${basePath}/settings`, settingsParamsFor(row)),
      })
    }
    if (config.viewAction) {
      actions.push({
        icon: 'eye',
        label: config.viewAction.label ?? 'Visualizar',
        disabled: !config.viewAction.perms.every((perm) => can(perm)),
        onPress: () => open(router, `${basePath}/view`, paramsFor(row)),
      })
    }
    if (!config.noToggle) {
      actions.push(
        inactive
          ? { icon: 'rotate-ccw', label: `Activar ${singularLower}`, success: true, disabled: !can(`${config.perm}restore`), onPress: () => toggleActive(row) }
          : { icon: 'trash-2', label: `Desactivar ${singularLower}`, danger: true, disabled: !can(`${config.perm}delete`), onPress: () => toggleActive(row) },
      )
    }
    return actions
  }

  // Columnas ordenables como en la web: módulos y submódulos no tienen descripción; roles y permisos se ordenan también por título
  const sorts = config.sorts ?? [SORTS[0], SORTS[1], ...((config.fields ?? []).some((field) => field.key === 'title') ? [{ column: 'title', label: 'Título' }] : []), ...(config.noDescription ? [] : [SORTS[2]])]
  const activeSort = sorts.find((item) => item.column === params.column) ?? sorts[0]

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
            <SearchInput placeholder={config.searchPlaceholder ?? `Buscar ${singularLower}...`} onSearch={list.setSearch} />
          </View>
          {config.settingsAction?.global && can(config.settingsAction.perm) ? (
            <Pressable style={styles.sortButton} onPress={() => open(router, `${basePath}/settings`)} accessibilityLabel="Configurar">
              <Feather name="settings" size={20} color={theme.gray700} />
            </Pressable>
          ) : null}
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
            text={config.noCreate ? 'Prueba con otra búsqueda.' : `Prueba con otra búsqueda o agrega ${article === 'la' ? 'una nueva' : 'un nuevo'} ${singularLower}.`}
          />
        ) : (
          rows.map((row, index) => {
            const inactive = !!row.deleted_at
            // El campo de tipo ícono (módulos y submódulos) no va como etiqueta: se dibuja en el círculo de la izquierda
            const iconField = (config.fields ?? []).find((field) => field.type === 'icon')
            // `hideEmpty`: la etiqueta solo sale si el registro tiene el dato (p. ej. el rango de tiempo de una parada,
            // que la web muestra como columna solo cuando el tipo de parada lo define)
            const extras = (config.fields ?? []).filter(
              (field) => field.list !== false && field.type !== 'icon' && !(field.hideEmpty && [null, undefined, ''].includes(getPath(row, field.listPath ?? field.key))),
            )
            // Cada registro lleva un tinte distinto (estable por su id), como las listas de las apps de referencia
            const tint = tintFor(theme, Number(row.id) || index)
            // `listFlag`: campo con el código ISO2 del país (países); el círculo muestra su bandera
            const flag = config.listFlag ? flagEmoji(row[config.listFlag]) : ''
            return (
              <Reveal key={row.id} index={index}>
                <PressableScale scaleTo={0.975} style={[styles.row, inactive && styles.rowInactive]} onPress={() => setSelected(row)} accessibilityRole="button">
                  <View style={[styles.badge, { backgroundColor: config.listIcon && !flag ? theme.navy : tint.bg }]}>
                    {flag ? (
                      <Text style={styles.flag} accessibilityLabel={`Bandera de ${row.name}`}>
                        {flag}
                      </Text>
                    ) : config.listIcon ? (
                      <Feather name={config.listIcon} size={22} color={theme.onBrand} />
                    ) : iconField && row[iconField.key] ? (
                      <NavIcon name={row[iconField.key]} size={18} color={tint.fg} />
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
                    {!config.noDescription && row.description ? (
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
                    {inactive ? <StatusPill label="Inactivo" tone="danger" /> : <Feather name="more-vertical" size={18} color={theme.gray400} />}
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

      {!config.noCreate && can(`${config.perm}store`) ? <Fab label={`Agregar ${config.singular}`} onPress={() => open(router, `${basePath}/create`, parentId !== undefined ? { id: parentId, name: parentName } : {})} /> : null}

      <ActionSheet
        visible={!!selected}
        onClose={() => setSelected(null)}
        title={selected?.name ?? ''}
        subtitle={`${config.singular} #${selected?.id ?? ''}`}
        actions={selected ? actionsFor(selected) : []}
      />

      <DropdownMenu visible={sortMenu} onClose={() => setSortMenu(false)}>
        {sorts.map((item) => {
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

export default CrudList
