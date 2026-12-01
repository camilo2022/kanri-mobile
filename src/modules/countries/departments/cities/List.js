import { useCallback, useRef, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Feather from '@expo/vector-icons/Feather'
import { usePageAction } from '../../../../context/ChromeContext'
import CitiesService from '../../../../services/cities.service'
import useCrudList from '../../../../hooks/useCrudList'
import { useStyles, useTheme } from '../../../../theme/ThemeContext'
import { font } from '../../../../theme/fonts'
import { cardShadow, radius, size, NAV_SPACE, navInsetOf } from '../../../../theme/layout'
import DropdownMenu, { MenuItem } from '../../../../components/DropdownMenu'
import ErrorState from '../../../../components/ErrorState'
import EmptyState from '../../../../components/EmptyState'
import Pagination from '../../../../components/Pagination'
import Reveal from '../../../../components/Reveal'
import SearchInput from '../../../../components/SearchInput'
import Spinner from '../../../../components/Spinner'

/**
 * Listado de ciudades de un departamento (countries/Cities.js de la web): solo lectura, con el patrón móvil
 * (buscador y orden arriba, una tarjeta por registro y paginación del servidor).
 *
 * @param {string|number} props.parentId - Id del departamento
 * @param {string} [props.subtitle] - Texto bajo el encabezado (país y departamento)
 */
const SORTS = [{ column: 'name', label: 'Ciudad' }, { column: 'id', label: 'ID' }]

const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 130 + NAV_SPACE, gap: 12 },
  parent: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: t.tints.blue.bg, borderRadius: radius.input, padding: 12 },
  parentText: { flex: 1, fontFamily: font.poppinsSemi, fontSize: 13, color: t.tints.blue.fg },
  toolbar: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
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
  badge: { width: size.iconBox, height: size.iconBox, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, gap: 2 },
  name: { fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
  side: { alignItems: 'flex-end', gap: 6 },
  idText: { fontFamily: font.interBold, fontSize: 11, color: t.textMuted },
  center: { alignItems: 'center', paddingVertical: 48, gap: 10 },
  centerText: { fontFamily: font.montserratBold, fontSize: 11, letterSpacing: 1.5, color: t.gray500 },
})

const CitiesList = ({ parentId, subtitle }) => {
  const insets = useSafeAreaInsets()
  const scrollRef = useRef(null)
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const [sortMenu, setSortMenu] = useState(false)

  const fetcher = useCallback((params) => CitiesService.all(params, parentId), [parentId])
  const list = useCrudList(fetcher, 'cities', undefined, { column: 'name', dir: 'asc' })
  const { params, rows, pagination, loading, refreshing } = list

  usePageAction('Listar Ciudades')

  // Al cambiar de página la lista vuelve arriba (antes quedaba el desplazamiento al final)
  const changePage = (page) => {
    scrollRef.current?.scrollTo?.({ y: 0, animated: false })
    list.setPage(page)
  }
  const changePerPage = (perPage) => {
    scrollRef.current?.scrollTo?.({ y: 0, animated: false })
    list.setPerPage(perPage)
  }
  const failed = !loading && !!list.error && rows.length === 0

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
            <SearchInput placeholder={'Buscar ciudad...'} onSearch={list.setSearch} />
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
          <EmptyState title="No hay datos para mostrar" text="Este departamento no tiene ciudades registradas." />
        ) : (
          rows.map((row, index) => (
            <Reveal key={row.id} index={index}>
              <View style={styles.row}>
                <View style={[styles.badge, { backgroundColor: theme.navy }]}>
                  <Feather name="map-pin" size={22} color={theme.onBrand} />
                </View>
                <View style={styles.body}>
                  <Text style={styles.name} numberOfLines={2}>
                    {row.name}
                  </Text>
                </View>
                <View style={styles.side}>
                  <Text style={styles.idText}>#{row.id}</Text>
                </View>
              </View>
            </Reveal>
          ))
        )}

        {failed ? null : (
          <Pagination current={pagination.current_page} last={pagination.total_pages} perPage={params.per_page} total={pagination.total} onPage={changePage} onPerPage={changePerPage} />
        )}
      </ScrollView>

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

export default CitiesList
