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
import SearchInput from '../../../../components/SearchInput'
import ProductionManagementService from '../../../../services/productionManagement.service'
import { processesService } from '../../../../services/processes.service'
import ProductionFilterSheet from '../../../../modules/productionManagement/ProductionFilterSheet'
import ProductionSheetCard from '../../../../modules/productionManagement/ProductionSheetCard'
import ProductionSummaryCard from '../../../../modules/productionManagement/ProductionSummaryCard'
import ReadyReferencesCard from '../../../../modules/productionManagement/ReadyReferencesCard'
import { summarize } from '../../../../modules/productionManagement/productionModel'
import { open, useRouteParams } from '../../../../navigation/params'

/**
 * Gestión de Producción, paso 2 (/management/production/view): programación de una colección. Arriba la colección
 * (con "Constructor", la "G. del Constructor" de la web) y el resumen plegable; luego "Por programar", el buscador
 * con el icono de filtros (marca → categoría → subcategoría, como navega la web; la web no filtra por estado de la
 * orden) y las fichas técnicas agrupadas por subcategoría con sus órdenes. Con permiso de guardar, cada ficha
 * permite "Agregar orden" y cada orden "Editar orden" y "Reasignar curva". Al volver de esas pantallas la
 * programación se recarga.
 */
const ALL = 'all'
// Fichas que se dibujan de una vez (cada una con 2 fotos y sus órdenes); "Ver más" agrega otras tantas. Dibujar las
// 620 fichas de C62026 a la vez cerraba la app por memoria
const PAGE = 10

const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 40 + NAV_SPACE, gap: 14 },
  hero: { backgroundColor: t.surface, borderRadius: radius.card, padding: 16, gap: 4, ...cardShadow, borderLeftWidth: 4, borderLeftColor: t.navy },
  heroLabel: { fontFamily: font.interBold, fontSize: 11, letterSpacing: 0.6, color: t.gray500 },
  heroName: { fontFamily: font.montserratBold, fontSize: 19, color: t.textEmphasis },
  heroText: { fontFamily: font.inter, fontSize: 13, color: t.gray600 },
  heroActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  heroButton: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: t.border },
  heroButtonText: { fontFamily: font.poppinsSemi, fontSize: 12, color: t.navyText },
  toolbar: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' }, // arriba: el aviso del buscador no baja el botón
  filterButton: { width: 50, height: 50, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: t.surface, borderWidth: 1, borderColor: t.border },
  filterDot: { position: 'absolute', top: 9, right: 9, width: 9, height: 9, borderRadius: 5, backgroundColor: t.blue },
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
  const [categoryId, setCategoryId] = useState(ALL)
  const [subcategoryId, setSubcategoryId] = useState(ALL)
  const [filterOpen, setFilterOpen] = useState(false)
  const [query, setQuery] = useState('')
  // Referencia elegida en "Por programar": deja solo las fichas con ese código
  const [pickedCode, setPickedCode] = useState('')
  // Cuántas fichas se muestran; vuelve a PAGE cada vez que cambian los filtros (se guarda junto a la clave del filtro)
  const [paging, setPaging] = useState({ key: '', limit: PAGE })
  // true cuando ya llegó la primera programación (al volver de editar una orden se recarga)
  const loaded = useRef(false)

  usePageAction(data?.collection?.name ?? 'Producción')

  // Carga como la web: primero la colección con el árbol de marcas (sin fichas, una sola petición) y luego las fichas
  // SOLO de la marca elegida (find?trademark_id=), guardadas en caché. "Todas" trae todas las marcas, con avance.
  // Antes se pedían todas las marcas al abrir (1 + N peticiones, 21-40 s en C62026) y la app se cerraba por memoria
  const [progress, setProgress] = useState(null)
  const fetchBase = useCallback(() => ProductionManagementService.find(id, {}).then((response) => response.data), [id])
  const fetchBrand = useCallback(
    (key) =>
      (key === ALL
        ? ProductionManagementService.find(id, undefined, (done, total) => setProgress({ done, total }))
        : ProductionManagementService.find(id, { trademark_id: key })
      ).then((response) => response.data?.collection?.technical_sheets ?? []),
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
    fetchBrand(brandKey === ALL ? ALL : activeBrand)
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
    Promise.all([fetchBase(), key !== null ? fetchBrand(key === ALL ? ALL : key) : Promise.resolve(null)])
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
  const summary = useMemo(() => summarize(sheets, levels), [sheets, levels])
  const brandOptions = [...treeBrands.map((item) => ({ value: item.id, label: item.name, count: item.count })), { value: ALL, label: 'Todas' }]
  const brand = treeBrands.find((item) => String(item.id) === String(activeBrand))
  const categoryOptions = brand ? [{ value: ALL, label: 'Todas' }, ...brand.categories.map((cat) => ({ value: cat.id, label: cat.name, count: cat.count }))] : []
  // La subcategoría se elige dentro de una categoría
  const category = brand?.categories.find((cat) => String(cat.id) === String(categoryId))
  const subcategoryOptions = category ? [{ value: ALL, label: 'Todas' }, ...category.subcategories.map((sub) => ({ value: sub.id, label: sub.name, count: sub.count }))] : []

  const chooseBrand = (value) => {
    setBrandId(value)
    setCategoryId(ALL)
    setSubcategoryId(ALL)
  }
  const chooseCategory = (value) => {
    setCategoryId(value)
    setSubcategoryId(ALL)
  }

  // Filtro por marca, categoría, subcategoría, referencia elegida y texto
  const shownSheets = useMemo(() => {
    const text = query.trim().toLowerCase()
    const picked = pickedCode.toLowerCase()
    return sheets
      .filter((sheet) => brandKey === ALL || String(sheet.product?.trademark?.id) === String(activeBrand))
      .filter((sheet) => categoryId === ALL || String(sheet.product?.subcategory?.category?.[0]?.id) === String(categoryId))
      .filter((sheet) => subcategoryId === ALL || String(sheet.product?.subcategory?.id) === String(subcategoryId))
      .filter((sheet) => !picked || codesOf(sheet).some((code) => code.toLowerCase().includes(picked)))
      .filter((sheet) => !text || matchesQuery(sheet, text))
      .sort((a, b) => String(a.product?.code ?? '').localeCompare(String(b.product?.code ?? ''), 'es'))
  }, [sheets, brandKey, activeBrand, categoryId, subcategoryId, query, pickedCode])

  const filterKey = `${brandKey}|${categoryId}|${subcategoryId}|${query}|${pickedCode}`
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
  return (
    <ScrollView
      contentContainerStyle={styles.scroll}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
    >
      <View style={styles.hero}>
        <Text style={styles.heroLabel}>COLECCIÓN ACTIVA</Text>
        <Text style={styles.heroName}>{collection.name}</Text>
        {collection.description ? <Text style={styles.heroText}>{collection.description}</Text> : null}
        <Text style={styles.heroText}>
          Código · {collection.settings?.code ?? '—'} · Vigencia · {collection.settings?.start_date ?? '—'} — {collection.settings?.end_date ?? '—'}
        </Text>
        <View style={styles.heroActions}>
          <Pressable style={styles.heroButton} onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Cambiar colección">
            <Feather name="repeat" size={14} color={theme.navyText} />
            <Text style={styles.heroButtonText}>Cambiar colección</Text>
          </Pressable>
          {canBuilders ? (
            <Pressable style={styles.heroButton} onPress={() => router.push('/management/production/builders')} accessibilityRole="button" accessibilityLabel="Gestión del constructor">
              <Feather name="sliders" size={14} color={theme.navyText} />
              <Text style={styles.heroButtonText}>G. del Constructor</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      {/* El resumen es de las fichas cargadas: la marca elegida (o todas con "Todas") */}
      <ProductionSummaryCard
        summary={summary}
        levels={levels}
        loading={!brandLoaded}
        subtitle={brandKey === ALL ? 'Todas las marcas' : (brand?.name ?? 'La marca')}
      />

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
          {categoryId !== ALL ? <View style={styles.filterDot} /> : null}
        </Pressable>
      </View>

      <Text style={styles.count}>
        {shownSheets.length} {shownSheets.length === 1 ? 'ficha técnica' : 'fichas técnicas'}
        {pickedCode ? ` · referencia ${pickedCode} (vuelve a tocarla en "Por programar" o "Por reprogramar" para quitar el filtro)` : ''}
      </Text>

      {!brandLoaded ? (
        <View style={styles.center}>
          <Spinner>
            <Text style={styles.centerText}>
              {brandKey === ALL && progress?.total ? `CARGANDO FICHAS · ${progress.done} DE ${progress.total} MARCAS` : 'CARGANDO FICHAS...'}
            </Text>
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

      <ProductionFilterSheet
        visible={filterOpen}
        onClose={() => setFilterOpen(false)}
        brandOptions={brandOptions}
        brand={activeBrand}
        onBrand={chooseBrand}
        categoryOptions={categoryOptions}
        category={categoryId}
        onCategory={chooseCategory}
        subcategoryOptions={subcategoryOptions}
        subcategory={subcategoryId}
        onSubcategory={setSubcategoryId}
      />
    </ScrollView>
  )
}

export default ProductionScreen
