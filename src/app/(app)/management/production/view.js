import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native'
import Spinner from '../../../../components/Spinner'
import { useFocusEffect, useRouter } from 'expo-router'
import Feather from '@expo/vector-icons/Feather'
import { useAuth } from '../../../../context/AuthContext'
import { useToast } from '../../../../context/ToastContext'
import { usePageAction } from '../../../../context/ChromeContext'
import { useStyles, useTheme } from '../../../../theme/ThemeContext'
import { font } from '../../../../theme/fonts'
import { cardShadow, radius, NAV_SPACE } from '../../../../theme/layout'
import ActionSheet from '../../../../components/ActionSheet'
import LocationPath from '../../../../components/LocationPath'
import SearchInput from '../../../../components/SearchInput'
import ProductionManagementService from '../../../../services/productionManagement.service'
import { processesService } from '../../../../services/processes.service'
import ProductionFilterSheet from '../../../../modules/productionManagement/ProductionFilterSheet'
import ProductionSheetCard from '../../../../modules/productionManagement/ProductionSheetCard'
import ReadyReferencesCard from '../../../../modules/productionManagement/ReadyReferencesCard'
import { open, useRouteParams } from '../../../../navigation/params'

/**
 * Gestión de Producción, paso 2 (/management/production/view): programación de una colección. Arriba la colección
 * (con "Constructor", la "G. del Constructor" de la web) y el resumen plegable; luego "Por programar", el buscador
 * con el icono de filtros (marca → categoría → subcategoría, como navega la web; la web no filtra por estado de la
 * orden) y las fichas técnicas agrupadas por subcategoría con sus órdenes. Con permiso de guardar, cada ficha
 * permite "Agregar orden" y cada orden "Editar orden" y "Reasignar curva". Al volver de esas pantallas la
 * programación se recarga.
 */
// Fichas que se dibujan de una vez (cada una con 2 fotos y sus órdenes); "Ver más" agrega otras tantas. Dibujar las
// 620 fichas de C62026 a la vez cerraba la app por memoria
const PAGE = 10

const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 40 + NAV_SPACE, gap: 14 },
  hero: { backgroundColor: t.surface, borderRadius: radius.card, padding: 16, gap: 4, ...cardShadow, borderLeftWidth: 4, borderLeftColor: t.navy },
  heroLabel: { fontFamily: font.interBold, fontSize: 11, letterSpacing: 0.6, color: t.gray500 },
  heroName: { fontFamily: font.montserratBold, fontSize: 19, color: t.textEmphasis },
  heroText: { fontFamily: font.inter, fontSize: 13, color: t.gray600 },
  heroTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  menuButton: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: t.gray200 },
  heroButton: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: t.border },
  heroButtonText: { fontFamily: font.poppinsSemi, fontSize: 12, color: t.navyText },
  toolbar: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' }, // arriba: el aviso del buscador no baja el botón
  filterButton: { width: 50, height: 50, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: t.surface, borderWidth: 1, borderColor: t.border },
  count: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  list: { gap: 12 },
  group: { gap: 10 },
  groupTitle: { fontFamily: font.montserratBold, fontSize: 14, color: t.textEmphasis, marginTop: 4 },
  center: { alignItems: 'center', paddingVertical: 40, gap: 10 },
  centerText: { fontFamily: font.montserratBold, fontSize: 11, letterSpacing: 1.5, color: t.gray500 },
  emptyText: { fontFamily: font.inter, fontSize: 14, color: t.textMuted, textAlign: 'center' },
  more: { justifyContent: 'center', backgroundColor: t.surface, minHeight: 48 },
})

// Códigos de la ficha: el producto y los productos asociados (STARA). La web busca en los dos (find?search=)
const codesOf = (sheet) => [sheet.product?.code, ...(sheet.products ?? []).map((product) => product.code)].filter(Boolean)

// Texto de búsqueda: referencias, código de ficha, marca, categoría, lote, color, tela o proveedor de la orden
const matchesQuery = (sheet, text) => {
  const orders = (sheet.production_orders ?? [])
    .map((order) => `${order.cut} ${order.color?.[0]?.name ?? ''} ${order.fabric?.model?.name ?? ''} ${order.supplier?.name ?? ''}`)
    .join(' ')
  const haystack = `${codesOf(sheet).join(' ')} ${sheet.code ?? ''} ${sheet.product?.trademark?.name ?? ''} ${sheet.product?.subcategory?.name ?? ''} ${orders}`
  return haystack.toLowerCase().includes(text)
}

const ProductionScreen = () => {
  const { id } = useRouteParams(['id'])
  const router = useRouter()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const toast = useToast()
  const { can } = useAuth()
  const canEdit = can('management.production.save')
  const canBuilders = can('cache.builders.all')
  const [data, setData] = useState(null)
  const [processes, setProcesses] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  // null = aún no se eligió: se usa la primera marca del árbol (como la web, que navega marca → categoría)
  const [brandId, setBrandId] = useState(null)
  // Fichas ya traídas por marca (caché): { [marca | 'all']: fichas[] }
  const [brandSheets, setBrandSheets] = useState({})
  // null = aún no se eligió: se usa la primera categoría de la marca y la primera subcategoría de la categoría (como la web)
  const [categoryId, setCategoryId] = useState(null)
  const [subcategoryId, setSubcategoryId] = useState(null)
  const [filterOpen, setFilterOpen] = useState(false)
  const [menu, setMenu] = useState(false)
  const [query, setQuery] = useState('')
  // Referencia elegida en "Por programar": deja solo las fichas con ese código
  const [pickedCode, setPickedCode] = useState('')
  // Cuántas fichas se muestran; vuelve a PAGE cada vez que cambian los filtros (se guarda junto a la clave del filtro)
  const [paging, setPaging] = useState({ key: '', limit: PAGE })
  // true cuando ya llegó la primera programación (al volver de editar una orden se recarga)
  const loaded = useRef(false)

  usePageAction(data?.collection?.name ?? 'Producción')

  // Carga como la web: primero la colección con el árbol de marcas (sin fichas, una sola petición) y luego las fichas
  // SOLO de la marca elegida (find?trademark_id=), guardadas en caché.
  // Antes se pedían todas las marcas al abrir (1 + N peticiones, 21-40 s en C62026) y la app se cerraba por memoria
  const fetchBase = useCallback(() => ProductionManagementService.find(id, {}).then((response) => response.data), [id])
  const fetchBrand = useCallback(
    (key) =>
      ProductionManagementService.find(id, { trademark_id: key }).then((response) => response.data?.collection?.technical_sheets ?? []),
    [id],
  )

  const reportError = useCallback(
    (error) => toast.error(error?.error?.message ?? error?.message ?? 'No se pudo cargar la programación'),
    [toast],
  )

  useEffect(() => {
    let active = true
    fetchBase()
      .then((fresh) => {
        if (active) {
          loaded.current = true
          setData(fresh)
        }
      })
      .catch((error) => {
        if (active) reportError(error)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    // Catálogo de procesos de la orden (columnas PROCESOS de la web); si falla, se muestran los guardados en la orden
    processesService
      .all({ in_production_order: true })
      .then((body) => {
        if (active) setProcesses(body.data?.processes ?? [])
      })
      .catch(() => null)
    return () => {
      active = false
    }
  }, [fetchBase, reportError])

  // Marcas del árbol (con sus categorías y cuántas fichas tiene cada una)
  const treeBrands = useMemo(() => {
    const byName = (a, b) => String(a.name).localeCompare(String(b.name), 'es')
    return Object.values(data?.collection?.tree ?? {})
      .map((item) => {
        const categories = Object.values(item.categories ?? {})
          .map((cat) => ({
            id: cat.id,
            name: cat.name,
            count: Object.values(cat.subcategories ?? {}).reduce((sum, sub) => sum + (Number(sub.technical_sheets_count) || 0), 0),
            subcategories: Object.values(cat.subcategories ?? {})
              .map((sub) => ({ id: sub.id, name: sub.name, count: Number(sub.technical_sheets_count) || 0 }))
              .sort(byName),
          }))
          .sort(byName)
        return { id: item.id, name: item.name, categories, count: categories.reduce((sum, cat) => sum + cat.count, 0) }
      })
      .sort(byName)
  }, [data])
  const activeBrand = brandId ?? treeBrands[0]?.id ?? null
  const brandKey = activeBrand === null ? null : String(activeBrand)
  const brandLoaded = brandKey !== null && brandSheets[brandKey] !== undefined

  // Fichas de la marca elegida: se piden solo si no están en caché
  useEffect(() => {
    if (!data || brandKey === null || brandSheets[brandKey] !== undefined) return undefined
    let active = true
    fetchBrand(activeBrand)
      .then((list) => {
        if (active) setBrandSheets((current) => ({ ...current, [brandKey]: list }))
      })
      .catch((error) => {
        if (!active) return
        reportError(error)
        setBrandSheets((current) => ({ ...current, [brandKey]: [] }))
      })
    return () => {
      active = false
    }
  }, [data, brandKey, activeBrand, brandSheets, fetchBrand, reportError])

  // Recargar: la colección y la marca que se está viendo (la caché de las demás se descarta)
  const refresh = useCallback(() => {
    setRefreshing(true)
    const key = brandKey
    Promise.all([fetchBase(), key !== null ? fetchBrand(key) : Promise.resolve(null)])
      .then(([fresh, list]) => {
        setData(fresh)
        setBrandSheets(list && key !== null ? { [key]: list } : {})
      })
      .catch(reportError)
      .finally(() => setRefreshing(false))
  }, [brandKey, fetchBase, fetchBrand, reportError])

  // Al volver de la edición de una orden se recarga (la primera vez la carga la efecto de arriba)
  const refreshRef = useRef(refresh)
  useEffect(() => {
    refreshRef.current = refresh
  })
  useFocusEffect(
    useCallback(() => {
      if (loaded.current) refreshRef.current()
    }, []),
  )

  const editOrder = (order) => open(router, '/management/production/orders/edit', { id, orderId: order.id })
  const addOrder = (sheet) => open(router, '/management/production/orders/edit', { id, sheetId: sheet.id })
  const reassignOrder = (order) => open(router, '/management/production/reassign', { id, orderId: order.id })

  const sheets = useMemo(() => (brandKey !== null ? (brandSheets[brandKey] ?? []) : []), [brandSheets, brandKey])
  const levels = useMemo(() => data?.levels ?? [], [data])
  const unworkedDates = useMemo(() => data?.unworked_dates ?? [], [data])
  const brandOptions = treeBrands.map((item) => ({ value: item.id, label: item.name, count: item.count }))
  const brand = treeBrands.find((item) => String(item.id) === String(activeBrand))
  const categoryOptions = brand ? brand.categories.map((cat) => ({ value: cat.id, label: cat.name, count: cat.count })) : []
  // Siempre hay una categoría y una subcategoría elegidas: la que se tocó, o la primera
  const category = brand?.categories.find((cat) => String(cat.id) === String(categoryId)) ?? brand?.categories[0]
  const activeCategory = category?.id ?? null
  const subcategoryOptions = category ? category.subcategories.map((sub) => ({ value: sub.id, label: sub.name, count: sub.count })) : []
  const subcategory = category?.subcategories.find((sub) => String(sub.id) === String(subcategoryId)) ?? category?.subcategories[0]
  const activeSubcategory = subcategory?.id ?? null

  const chooseBrand = (value) => {
    setBrandId(value)
    setCategoryId(null)
    setSubcategoryId(null)
  }
  const chooseCategory = (value) => {
    setCategoryId(value)
    setSubcategoryId(null)
  }

  // Filtro por marca, categoría, subcategoría, referencia elegida y texto
  const shownSheets = useMemo(() => {
    const text = query.trim().toLowerCase()
    const picked = pickedCode.toLowerCase()
    return sheets
      .filter((sheet) => String(sheet.product?.trademark?.id) === String(activeBrand))
      .filter((sheet) => activeCategory === null || String(sheet.product?.subcategory?.category?.[0]?.id) === String(activeCategory))
      .filter((sheet) => activeSubcategory === null || String(sheet.product?.subcategory?.id) === String(activeSubcategory))
      .filter((sheet) => !picked || codesOf(sheet).some((code) => code.toLowerCase().includes(picked)))
      .filter((sheet) => !text || matchesQuery(sheet, text))
      .sort((a, b) => String(a.product?.code ?? '').localeCompare(String(b.product?.code ?? ''), 'es'))
  }, [sheets, activeBrand, activeCategory, activeSubcategory, query, pickedCode])

  const filterKey = `${brandKey}|${activeCategory}|${activeSubcategory}|${query}|${pickedCode}`
  const limit = paging.key === filterKey ? paging.limit : PAGE
  const pagedSheets = useMemo(() => shownSheets.slice(0, limit), [shownSheets, limit])
  const remaining = shownSheets.length - pagedSheets.length

  // Agrupadas por subcategoría, como las tarjetas de subcategoría de la web
  const groups = useMemo(() => {
    const map = new Map()
    pagedSheets.forEach((sheet) => {
      const key = sheet.product?.subcategory?.id ?? 'none'
      if (!map.has(key)) map.set(key, { key, name: sheet.product?.subcategory?.name ?? 'Sin subcategoría', sheets: [] })
      map.get(key).sheets.push(sheet)
    })
    return [...map.values()].sort((a, b) => String(a.name).localeCompare(String(b.name), 'es'))
  }, [pagedSheets])

  if (loading) {
    return (
      <View style={styles.center}>
        <Spinner screen>
          <Text style={styles.centerText}>CARGANDO DATOS...</Text>
        </Spinner>
      </View>
    )
  }

  if (!data?.collection) {
    return (
      <View style={styles.center}>
        <Feather name="alert-circle" size={40} color={theme.gray400} />
        <Text style={styles.emptyText}>No se pudo cargar la programación. Desliza hacia abajo para intentar de nuevo.</Text>
      </View>
    )
  }

  const collection = data.collection
  const menuActions = [
    { icon: 'repeat', label: 'Cambiar colección', onPress: () => router.back() },
    ...(canBuilders ? [{ icon: 'sliders', label: 'G. del Constructor', onPress: () => router.push('/management/production/builders') }] : []),
  ]
  return (
    <ScrollView
      contentContainerStyle={styles.scroll}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
    >
      <View style={styles.hero}>
        <Pressable style={styles.heroTop} onPress={() => setMenu(true)} accessibilityRole="button" accessibilityLabel="Opciones de la colección">
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={styles.heroLabel}>COLECCIÓN ACTIVA</Text>
            <Text style={styles.heroName}>{collection.name}</Text>
            {collection.description ? <Text style={styles.heroText}>{collection.description}</Text> : null}
            <Text style={styles.heroText}>
              Código · {collection.settings?.code ?? '—'} · Vigencia · {collection.settings?.start_date ?? '—'} — {collection.settings?.end_date ?? '—'}
            </Text>
          </View>
          <Pressable style={styles.menuButton} onPress={() => setMenu(true)} accessibilityRole="button" accessibilityLabel="Más acciones">
            <Feather name="more-vertical" size={20} color={theme.gray700} />
          </Pressable>
        </Pressable>
      </View>

      <ReadyReferencesCard readyReferences={data.ready_references} search={pickedCode} onPick={setPickedCode} />
      <ReadyReferencesCard
        variant="reprogram"
        readyReferences={data.ready_references}
        unworkedDates={unworkedDates}
        search={pickedCode}
        onPick={setPickedCode}
      />

      <View style={styles.toolbar}>
        <View style={{ flex: 1 }}>
          <SearchInput placeholder="Buscar referencia, lote, color, tela…" onSearch={setQuery} />
        </View>
        <Pressable style={styles.filterButton} onPress={() => setFilterOpen(true)} accessibilityRole="button" accessibilityLabel="Filtrar">
          <Feather name="sliders" size={20} color={theme.gray700} />
        </Pressable>
      </View>

      <LocationPath parts={[brand?.name, category?.name, subcategory?.name]} />

      <Text style={styles.count}>
        {shownSheets.length} {shownSheets.length === 1 ? 'ficha técnica' : 'fichas técnicas'}
        {pickedCode ? ` · referencia ${pickedCode} (vuelve a tocarla en "Por programar" o "Por reprogramar" para quitar el filtro)` : ''}
      </Text>

      {!brandLoaded ? (
        <View style={styles.center}>
          <Spinner>
            <Text style={styles.centerText}>CARGANDO FICHAS...</Text>
          </Spinner>
        </View>
      ) : shownSheets.length === 0 ? (
        <View style={styles.center}>
          <Feather name="inbox" size={40} color={theme.gray400} />
          <Text style={styles.emptyText}>No hay fichas con esos filtros</Text>
        </View>
      ) : (
        <View style={styles.list}>
          {groups.map((group) => (
            <View key={group.key} style={styles.group}>
              <Text style={styles.groupTitle}>{group.name}</Text>
              {group.sheets.map((sheet) => (
                <ProductionSheetCard
                  key={sheet.id}
                  sheet={sheet}
                  levels={levels}
                  processes={processes}
                  unworkedDates={unworkedDates}
                  onEditOrder={canEdit ? editOrder : null}
                  onReassignOrder={canEdit ? reassignOrder : null}
                  onAddOrder={canEdit ? () => addOrder(sheet) : null}
                />
              ))}
            </View>
          ))}
          {remaining > 0 ? (
            <Pressable
              style={[styles.heroButton, styles.more]}
              onPress={() => setPaging({ key: filterKey, limit: limit + PAGE })}
              accessibilityRole="button"
              accessibilityLabel="Ver más fichas"
            >
              <Feather name="chevrons-down" size={14} color={theme.navyText} />
              <Text style={styles.heroButtonText}>
                Ver más fichas ({remaining} {remaining === 1 ? 'restante' : 'restantes'})
              </Text>
            </Pressable>
          ) : null}
        </View>
      )}

      <ActionSheet visible={menu} onClose={() => setMenu(false)} title={collection.name} subtitle="Acciones de la colección" actions={menuActions} />

      <ProductionFilterSheet
        visible={filterOpen}
        onClose={() => setFilterOpen(false)}
        brandOptions={brandOptions}
        brand={activeBrand}
        onBrand={chooseBrand}
        categoryOptions={categoryOptions}
        category={activeCategory}
        onCategory={chooseCategory}
        subcategoryOptions={subcategoryOptions}
        subcategory={activeSubcategory}
        onSubcategory={setSubcategoryId}
      />
    </ScrollView>
  )
}

export default ProductionScreen
