import { useCallback, useRef, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native'
import { useFocusEffect } from 'expo-router'
import Feather from '@expo/vector-icons/Feather'
import { useConfirm } from '../context/ConfirmContext'
import { useToast } from '../context/ToastContext'
import { usePageAction } from '../context/ChromeContext'
import useCrudList from '../hooks/useCrudList'
import useListFilters from '../hooks/useListFilters'
import { useStyles, useTheme } from '../theme/ThemeContext'
import { font } from '../theme/fonts'
import { cardShadow, radius, size, NAV_SPACE } from '../theme/layout'
import ActionSheet from './ActionSheet'
import DropdownMenu, { MenuItem } from './DropdownMenu'
import ErrorState from './ErrorState'
import EmptyState from './EmptyState'
import Fab from './Fab'
import FilterSheet from './FilterSheet'
import { ActiveFilters, FilterButton } from './ListFilters'
import Pagination from './Pagination'
import PressableScale from './PressableScale'
import Reveal from './Reveal'
import SearchInput from './SearchInput'
import StatusPill from './StatusPill'
import Spinner from './Spinner'
import MoreDots from './MoreDots'

const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 110 + NAV_SPACE, gap: 12 },
  toolbar: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' }, // arriba: el aviso del buscador no baja los botones
  sortButton: { width: size.input, height: size.input, borderRadius: radius.button, alignItems: 'center', justifyContent: 'center', backgroundColor: t.surface, borderWidth: 1.5, borderColor: t.border },
  count: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  center: { alignItems: 'center', paddingVertical: 48, gap: 10 },
  centerText: { fontFamily: font.montserratBold, fontSize: 11, letterSpacing: 1.5, color: t.gray500 },
  // Tarjeta de un registro
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: t.surface, borderRadius: radius.card, padding: 14, ...cardShadow },
  rowInactive: { opacity: 0.6 },
  body: { flex: 1, gap: 2 },
  name: { fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
  detail: { fontFamily: font.inter, fontSize: 13, color: t.gray600 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  tag: { backgroundColor: t.surfaceAlt, borderWidth: 1, borderColor: t.border, borderRadius: radius.xs, paddingHorizontal: 8, paddingVertical: 3 },
  tagText: { fontFamily: font.inter, fontSize: 11, color: t.gray700 },
  side: { alignItems: 'flex-end', gap: 6 },
  idText: { fontFamily: font.interBold, fontSize: 11, color: t.textMuted },
})

/**
 * Tarjeta de un registro: foto o ícono a la izquierda, nombre (Montserrat bold), detalle (Inter), etiquetas
 * pequeñas y, a la derecha, el #id con "Inactivo" o el indicador de acciones.
 *
 * @param {React.ReactNode} avatar - Avatar o ícono de la izquierda
 * @param {Array<{label: string, value: any}|string>} [tags] - etiquetas cortas ('Cargo: OPERARIO')
 */
export const RecordCard = ({ id, inactive, avatar, name, detail, tags = [], onPress, children }) => {
  const styles = useStyles(makeStyles)
  const visibleTags = tags.filter((tag) => (typeof tag === 'string' ? tag : tag.value !== null && tag.value !== undefined && tag.value !== ''))
  return (
    <PressableScale scaleTo={0.975} style={[styles.row, inactive && styles.rowInactive]} onPress={onPress} accessibilityRole="button">
      {avatar}
      <View style={styles.body}>
        <Text style={styles.name} numberOfLines={2}>
          {name || '—'}
        </Text>
        {detail ? (
          <Text style={styles.detail} numberOfLines={2}>
            {detail}
          </Text>
        ) : null}
        {visibleTags.length ? (
          <View style={styles.tags}>
            {visibleTags.map((tag, index) => (
              <View key={index} style={styles.tag}>
                <Text style={styles.tagText}>{typeof tag === 'string' ? tag : `${tag.label}: ${tag.value}`}</Text>
              </View>
            ))}
          </View>
        ) : null}
        {children}
      </View>
      <View style={styles.side}>
        <Text style={styles.idText}>#{id}</Text>
        {inactive ? <StatusPill label="Inactivo" tone="danger" /> : <MoreDots />}
      </View>
    </PressableScale>
  )
}

/**
 * Confirma y ejecuta desactivar / activar un registro, con los mismos textos que la web.
 *
 * @param {Object} options
 * @param {Object} options.service - con remove(id) y restore(id)
 * @param {string} options.singular - 'Usuario'
 * @param {boolean} [options.feminine] - 'a la persona' / 'desactivada'
 * @param {string} [options.offNote] - frase extra al desactivar
 * @param {string} [options.onNote] - frase extra al activar
 * @returns {(row: Object, name: string, reload: Function) => Promise<void>}
 */
export const useToggleActive = ({ service, singular, feminine = false, offNote = '', onNote = '' }) => {
  const confirm = useConfirm()
  const toast = useToast()
  const lower = singular.toLowerCase()
  const end = feminine ? 'a' : 'o'
  return async (row, name, reload) => {
    const active = !row.deleted_at
    const verb = active ? 'desactivar' : 'activar'
    const note = active ? offNote : onNote
    const ok = await confirm({
      icon: 'warning',
      title: `${active ? 'Desactivar' : 'Activar'} ${singular}`,
      message: `Estás a punto de ${verb} ${feminine ? 'a la' : 'al'} ${lower}`,
      emphasis: name,
      question: `${note ? `${note} ` : ''}¿Deseas continuar?`,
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
      toast.success(`${singular} ${active ? 'desactivad' : 'activad'}${end} con éxito`)
      reload()
    } catch (error) {
      toast.error(error?.error?.message ?? error?.message ?? 'No se pudo completar la acción')
    }
  }
}

/**
 * Marco de un listado con tarjetas propias (usuarios, personas, empleados), con el mismo patrón móvil que
 * crud/CrudList: buscador y botón de orden arriba, conteo, una tarjeta por registro que al
 * tocarse abre la hoja de acciones, paginación del servidor y botón flotante "+" para agregar.
 * Lo que cambia entre módulos es la tarjeta (`renderItem`) y las acciones de la hoja (`actionsFor`).
 *
 * @param {string} action - Título del encabezado ('Listar Usuarios')
 * @param {Function} fetcher - (params) => Promise con la respuesta de /all
 * @param {string} listKey - clave de la lista en `data`
 * @param {Array<{column: string, label: string}>} sorts - columnas de orden (la primera es la inicial)
 * @param {Function} renderItem - (row, open) => tarjeta; `open()` abre la hoja de acciones de esa fila
 * @param {Function} actionsFor - (row, { reload }) => acciones de la hoja (ver ActionSheet)
 * @param {Function} sheetTitle - (row) => título de la hoja
 * @param {Function} [sheetSubtitle] - (row) => subtítulo de la hoja
 * @param {{ title: string, fields: Array, fetchOptions: Function }} [filters] - filtros por columna (ver useListFilters)
 * @param {boolean} [canAdd] - muestra el botón flotante
 * @param {Function} [onAdd]
 * @param {string} [addLabel] - texto de accesibilidad del botón flotante
 */
const RecordList = ({
  action,
  searchPlaceholder = 'Buscar...',
  fetcher,
  listKey,
  sorts,
  renderItem,
  actionsFor,
  sheetTitle,
  sheetSubtitle,
  filters,
  canAdd = false,
  onAdd,
  addLabel = 'Agregar',
}) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const [sortMenu, setSortMenu] = useState(false)
  const [selected, setSelected] = useState(null)
  const list = useCrudList(fetcher, listKey, undefined, { column: sorts[0].column })
  const { params, rows, pagination, loading, refreshing } = list
  const columnFilters = useListFilters({ list, fields: filters?.fields, fetchOptions: filters?.fetchOptions })

  usePageAction(action)

  // Al volver de crear, editar o gestionar, se refresca el listado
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

  const activeSort = sorts.find((item) => item.column === params.column) ?? sorts[0]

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
            <SearchInput placeholder={searchPlaceholder} onSearch={list.setSearch} />
          </View>
          {filters ? <FilterButton filters={columnFilters} style={styles.sortButton} /> : null}
          <Pressable style={styles.sortButton} onPress={() => setSortMenu(true)} accessibilityLabel="Ordenar">
            <Feather name="sliders" size={20} color={theme.gray700} />
          </Pressable>
        </View>
        {filters ? <ActiveFilters filters={columnFilters} /> : null}

        {!loading ? (
          <Text style={styles.count}>
            {pagination.total} {pagination.total === 1 ? 'registro' : 'registros'} · orden por {activeSort.label.toLowerCase()}{' '}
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
          <EmptyState title="No hay datos para mostrar" text="Prueba con otra búsqueda o cambia el filtro." />
        ) : (
          rows.map((row, index) => (
            <Reveal key={row.id ?? index} index={index}>
              {renderItem(row, () => setSelected(row))}
            </Reveal>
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

      {canAdd ? <Fab label={addLabel} onPress={onAdd} /> : null}

      <ActionSheet
        visible={!!selected}
        onClose={() => setSelected(null)}
        title={selected ? sheetTitle(selected) : ''}
        subtitle={selected && sheetSubtitle ? sheetSubtitle(selected) : undefined}
        actions={selected ? actionsFor(selected, { reload: list.reload }) : []}
      />

      {filters ? <FilterSheet title={filters.title} filters={columnFilters} /> : null}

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

export default RecordList
