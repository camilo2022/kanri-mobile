import { useEffect, useMemo, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native'
import Spinner from '../../../../components/Spinner'
import { usePreventRemove, useRouter } from 'expo-router'
import Feather from '@expo/vector-icons/Feather'
import { useAuth } from '../../../../context/AuthContext'
import { useConfirm } from '../../../../context/ConfirmContext'
import { useToast } from '../../../../context/ToastContext'
import { usePageAction } from '../../../../context/ChromeContext'
import { useStyles, useTheme } from '../../../../theme/ThemeContext'
import { font } from '../../../../theme/fonts'
import { cardShadow, radius, NAV_SPACE } from '../../../../theme/layout'
import ActionSheet from '../../../../components/ActionSheet'
import Button from '../../../../components/Button'
import Fab from '../../../../components/Fab'
import SearchInput from '../../../../components/SearchInput'
import CollectionManagementService from '../../../../services/collectionManagement.service'
import useCollectionManagement from '../../../../modules/collectionManagement/useCollectionManagement'
import ChipRow from '../../../../modules/collectionManagement/ChipRow'
import CollectionProgress from '../../../../modules/collectionManagement/CollectionProgress'
import PickerSheet from '../../../../modules/collectionManagement/PickerSheet'
import SheetCard from '../../../../modules/collectionManagement/SheetCard'
import { applyLocation, buildPayload, formatDate, isNewSheet, sheetReference } from '../../../../modules/collectionManagement/sheetModel'
import { open, useRouteParams } from '../../../../navigation/params'

/**
 * Gestión de Colecciones, paso 2 (/management/collections/view): la colección activa. Arriba el resumen (código,
 * vigencia y avance por estados); luego la navegación Marca → Categoría → Subcategoría con fichas horizontales y la
 * lista de fichas técnicas como tarjetas. El "+" flotante crea una ficha en la subcategoría elegida; las acciones
 * secundarias (sincronizar, asociar marca/categoría/subcategoría, guardar cambios, cambiar colección) van en la hoja
 * de acciones. Al tocar una ficha se abren sus acciones (editar, reasignar, descartar o eliminar la fila nueva).
 *
 * Como la tabla web, las fichas editadas quedan pendientes y "Guardar cambios" las envía todas; las que fallan quedan
 * marcadas en rojo (y su marca, categoría y subcategoría con el ícono de alerta).
 */
const ALL = 'all'
const sheetsOf = (sub) => sub.sheets
const totalOf = (subs) => subs.reduce((sum, sub) => sum + sub.total, 0)

const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 110 + NAV_SPACE, gap: 14 },
  hero: { backgroundColor: t.surface, borderRadius: radius.card, padding: 16, ...cardShadow },
  heroTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  heroIcon: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: t.navy },
  heroLabel: { fontFamily: font.interBold, fontSize: 11, letterSpacing: 0.6, color: t.gray500 },
  heroName: { fontFamily: font.montserratBold, fontSize: 19, color: t.textEmphasis, marginTop: 2 },
  heroText: { fontFamily: font.inter, fontSize: 13, color: t.gray600, marginTop: 3 },
  more: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: t.tertiaryBg },
  divider: { height: 1, backgroundColor: t.border, marginVertical: 14 },
  warnBox: { backgroundColor: t.warningSoft, borderRadius: 12, padding: 12, gap: 8 },
  warnText: { fontFamily: font.inter, fontSize: 13, color: t.warningDark },
  level: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  levelText: { flex: 1, fontFamily: font.montserratBold, fontSize: 14, color: t.textEmphasis },
  levelHint: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  count: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  center: { alignItems: 'center', paddingVertical: 40, gap: 10 },
  centerText: { fontFamily: font.montserratBold, fontSize: 11, letterSpacing: 1.5, color: t.gray500 },
  emptyTitle: { fontFamily: font.montserratBold, fontSize: 15, color: t.gray500, textAlign: 'center' },
  emptyText: { fontFamily: font.inter, fontSize: 13, color: t.textMuted, textAlign: 'center' },
  list: { gap: 12 },
  saveBox: { marginTop: 14, gap: 10 },
  saveText: { fontFamily: font.interSemi, fontSize: 13, color: t.textMuted },
})

const Level = ({ icon, title, hint }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  return (
    <View style={styles.level}>
      <Feather name={icon} size={16} color={theme.navyText} />
      <Text style={styles.levelText}>{title}</Text>
      {hint ? <Text style={styles.levelHint}>{hint}</Text> : null}
    </View>
  )
}

const CollectionScreen = () => {
  const { id } = useRouteParams(['id'])
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const { can } = useAuth()
  const canSave = can('management.collections.save')
  const manager = useCollectionManagement()
  const { catalogs, catalogError, collection, loadingCollection, loadingSheets, loadedScopes, merged, drafts, errors, draftCount, tree, hasExtras } = manager
  const unsaved = draftCount > 0 || hasExtras

  const [brandId, setBrandId] = useState(null)
  const [categoryId, setCategoryId] = useState(null)
  const [subcategoryId, setSubcategoryId] = useState(ALL)
  const [query, setQuery] = useState('')
  const [menu, setMenu] = useState(false)
  const [picker, setPicker] = useState(null) // 'brand' | 'category' | 'subcategory' | null
  const [subOptions, setSubOptions] = useState(null)
  const [refreshing, setRefreshing] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [savingAll, setSavingAll] = useState(false)
  const [selectedSheet, setSelectedSheet] = useState(null) // ficha cuya hoja de acciones está abierta
  // Reasignar (modal de la web): { sheet, step: 'category' | 'subcategory', category, options }
  const [reassign, setReassign] = useState(null)

  const loaded = collection && String(collection.id) === String(id)
  usePageAction(loaded ? collection.name : 'Colección')

  const load = async (silent = false) => {
    try {
      await Promise.all([manager.loadCatalogs(), manager.loadCollection(id)])
    } catch (error) {
      toast.error(error?.error?.message ?? error?.message ?? 'No se pudo cargar la colección')
      if (!silent) router.back()
    }
  }

  // Al entrar se carga la colección (salvo que ya sea la misma que estaba abierta)
  useEffect(() => {
    if (!loaded) load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  // Si lo elegido ya no existe (o nada está elegido), se toma la primera marca/categoría para no dejar la pantalla vacía
  const brand = tree.find((item) => String(item.id) === String(brandId)) ?? tree[0]
  const category = brand?.categories.find((item) => String(item.id) === String(categoryId)) ?? brand?.categories[0]

  // El backend no manda las fichas con la colección: se piden por marca y categoría al elegirlas (como la web) y otra vez
  // si la colección se recarga. Si falla, no se reintenta solo (se recarga con sincronizar o deslizando)
  const scope = brand && category ? `${brand.id}:${category.id}` : null
  const [failedScope, setFailedScope] = useState(null)
  useEffect(() => {
    if (!loaded || !scope || loadedScopes[scope] || failedScope === scope) return
    manager.loadSheets(id, brand.id, category.id).catch((error) => {
      setFailedScope(scope)
      toast.error(error?.error?.message ?? error?.message ?? 'No se pudieron cargar las fichas técnicas')
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, scope, loadedScopes, failedScope])
  const sheetsLoading = !!scope && !loadedScopes[scope] && failedScope !== scope

  // Subcategorías que se pueden asociar a la categoría elegida (se piden al abrir la hoja)
  const openPicker = (kind) => {
    setPicker(kind)
    if (kind !== 'subcategory' || !category) return
    setSubOptions(null)
    CollectionManagementService.subcategories(category.id)
      .then((response) => setSubOptions(response.data?.subcategories ?? []))
      .catch((error) => {
        setSubOptions([])
        toast.error(error?.error?.message ?? 'No se pudieron cargar las subcategorías')
      })
  }

  // Lo no guardado (fichas pendientes y asociaciones hechas a mano) solo vive en memoria: al salir se avisa, como
  // "Cambiar colección" en la web, y si se confirma se descarta
  usePreventRemove(unsaved && !leaving, async ({ repeat }) => {
    const ok = await confirm({
      icon: 'warning',
      title: 'Cambiar colección',
      message: 'Atención: si cambias de colección, toda la información no guardada se perderá.',
      question: '¿Deseas continuar?',
      confirmText: 'Sí, cambiar',
      cancelText: 'Cancelar',
    })
    if (!ok) {
      toast.error('Acción cancelada')
      return
    }
    setLeaving(true)
    manager.clearCollection()
    repeat()
  })

  const allSheets = useMemo(() => Object.values(merged), [merged])
  // Fichas con errores del último guardado
  const failed = (sheet) => !!errors[sheet.id]
  const anyFailed = (list) => list.some(failed)
  const categorySheets = useMemo(() => (category ? category.subcategories.flatMap(sheetsOf) : []), [category])
  const visibleSheets = useMemo(() => {
    const base = subcategoryId === ALL ? categorySheets : (category?.subcategories.find((s) => String(s.id) === String(subcategoryId))?.sheets ?? [])
    const text = query.trim().toLowerCase()
    const filtered = text
      ? base.filter((sheet) => `${sheetReference(sheet)} ${sheet.code ?? ''} ${sheet.observation ?? ''}`.toLowerCase().includes(text))
      : base
    return [...filtered].sort((a, b) => sheetReference(a).localeCompare(sheetReference(b)))
  }, [categorySheets, category, subcategoryId, query])

  const subcategory = category?.subcategories.find((s) => String(s.id) === String(subcategoryId))

  const chooseBrand = (value) => {
    setBrandId(value)
    setCategoryId(null)
    setSubcategoryId(ALL)
  }
  const chooseCategory = (value) => {
    setCategoryId(value)
    setSubcategoryId(ALL)
  }

  const pickerOptions = useMemo(() => {
    if (picker === 'brand') return (catalogs?.trademarks ?? []).filter((item) => !tree.some((b) => b.id === item.id))
    if (picker === 'category') return (catalogs?.categories ?? []).filter((item) => !brand?.categories.some((c) => c.id === item.id))
    if (picker === 'subcategory') return (subOptions ?? []).filter((item) => !category?.subcategories.some((s) => s.id === item.id))
    return []
  }, [picker, catalogs, tree, brand, category, subOptions])

  const associate = (item) => {
    if (picker === 'brand') {
      manager.addBrand(item)
      chooseBrand(item.id)
      toast.success('Marca asociada correctamente')
    } else if (picker === 'category') {
      manager.addCategory(brand.id, item)
      chooseCategory(item.id)
      toast.success('Categoría asociada correctamente')
    } else if (picker === 'subcategory') {
      manager.addSubcategory(brand.id, category.id, item)
      setSubcategoryId(item.id)
      toast.success('Subcategoría asociada correctamente')
    }
    setPicker(null)
  }

  // "Sincronizar información" de la web recarga los catálogos; la colección se recarga solo si no hay nada sin guardar
  // (recargarla borraría los cambios pendientes)
  const sync = async () => {
    setRefreshing(true)
    try {
      if (unsaved) {
        await manager.loadCatalogs(true)
        toast.info('Catálogos sincronizados. La colección no se recargó para no perder los cambios sin guardar.')
        return
      }
      setFailedScope(null)
      await Promise.all([manager.loadCatalogs(true), manager.loadCollection(id)])
      toast.success('Información sincronizada')
    } catch (error) {
      toast.error(error?.error?.message ?? error?.message ?? 'No se pudo sincronizar la información')
    } finally {
      setRefreshing(false)
    }
  }

  const newSheet = () => {
    if (!brand || !category) {
      toast.warning('Elige una marca y una categoría')
      return
    }
    if (!subcategory) {
      toast.warning('Elige una subcategoría para crear la ficha')
      return
    }
    open(router, '/management/collections/sheets/edit', {
      id,
      sheetId: 'new',
      brand: brand.id,
      brandName: brand.name,
      category: category.id,
      categoryName: category.name,
      subcategory: subcategory.id,
      subcategoryName: subcategory.name,
    })
  }

  // "Guardar Cambios" de la web: guarda todas las fichas pendientes, una por una
  const saveAll = async () => {
    const ok = await confirm({
      icon: 'question',
      title: 'Guardar información',
      message: `Se guardarán todos los cambios realizados sobre los elementos de la colección ${collection.name}.`,
      question: '¿Deseas continuar?',
      confirmText: 'Sí, guardar',
      cancelText: 'Cancelar',
    })
    if (!ok) {
      toast.error('Acción cancelada')
      return
    }
    setSavingAll(true)
    try {
      const { saved, total } = await manager.saveDrafts(buildPayload)
      if (saved === total) toast.success('Se guardaron todas las fichas técnicas modificadas')
      else toast.warning(`Se guardaron ${saved} de ${total} fichas técnicas. Revisa las marcadas con errores.`)
    } finally {
      setSavingAll(false)
    }
  }


  // Reasignar: primero la categoría y luego la subcategoría (la marca y la colección no cambian, como en la web)
  const startReassign = (sheet) => setReassign({ sheet, step: 'category' })
  const chooseReassignCategory = (item) => {
    setReassign((current) => ({ ...current, step: 'subcategory', category: item, options: null }))
    CollectionManagementService.subcategories(item.id)
      .then((response) => setReassign((current) => (current ? { ...current, options: response.data?.subcategories ?? [] } : current)))
      .catch((error) => {
        setReassign((current) => (current ? { ...current, options: [] } : current))
        toast.error(error?.error?.message ?? 'No se pudieron cargar las subcategorías')
      })
  }
  const chooseReassignSubcategory = async (item) => {
    const { sheet, category: target } = reassign
    setReassign(null)
    const ok = await confirm({
      icon: 'warning',
      title: 'Editar fila',
      message: 'La información seleccionada es importante y puede afectar la asociación actual de la ficha técnica.',
      question: '¿Deseas continuar?',
      confirmText: 'Sí, actualizar',
      cancelText: 'Cancelar',
    })
    if (!ok) {
      toast.error('Acción cancelada')
      return
    }
    manager.setDraft(sheet.id, applyLocation(sheet, target, item))
    toast.success('Fila actualizada correctamente')
  }

  const discardSheet = async (sheet) => {
    const isNew = isNewSheet(sheet)
    const ok = await confirm({
      icon: 'warning',
      title: isNew ? 'Eliminar fila' : 'Descartar cambios',
      message: isNew ? 'Se eliminará la fila. La información ingresada será eliminada.' : 'La ficha volverá a la última versión guardada.',
      question: '¿Deseas continuar?',
      confirmText: isNew ? 'Sí, eliminar' : 'Sí, descartar',
      cancelText: 'Cancelar',
      danger: true,
    })
    if (!ok) {
      toast.error('Acción cancelada')
      return
    }
    manager.discardDraft(sheet.id)
    toast.success(isNew ? 'Fila eliminada correctamente' : 'Cambios descartados')
  }

  const sheetActions = (sheet) => {
    if (!sheet) return []
    const isNew = isNewSheet(sheet)
    return [
      ...(canSave ? [{ icon: 'refresh-cw', label: 'Reasignar categoría / subcategoría', onPress: () => startReassign(sheet) }] : []),
      ...(canSave && drafts[sheet.id] && !isNew ? [{ icon: 'rotate-ccw', label: 'Descartar cambios', danger: true, onPress: () => discardSheet(sheet) }] : []),
      ...(canSave && isNew ? [{ icon: 'trash-2', label: 'Eliminar fila', danger: true, onPress: () => discardSheet(sheet) }] : []),
    ]
  }

  const menuActions = [
    ...(canSave && draftCount > 0
      ? [{ icon: 'save', label: `Guardar cambios (${draftCount})`, success: true, disabled: savingAll, onPress: saveAll }]
      : []),
    { icon: 'refresh-cw', label: 'Sincronizar información', onPress: sync },
    { icon: 'bookmark', label: 'Asociar marca', disabled: !canSave || !catalogs, onPress: () => openPicker('brand') },
    { icon: 'folder', label: `Asociar categoría${brand ? ` a ${brand.name}` : ''}`, disabled: !canSave || !brand, onPress: () => openPicker('category') },
    { icon: 'folder-plus', label: `Asociar subcategoría${category ? ` a ${category.name}` : ''}`, disabled: !canSave || !category, onPress: () => openPicker('subcategory') },
    { icon: 'repeat', label: 'Cambiar colección', onPress: () => router.back() },
  ]

  const pickerTitles = {
    brand: { title: 'Asociar marca', subtitle: 'Marcas que aún no están en la colección', icon: 'bookmark' },
    category: { title: 'Asociar categoría', subtitle: brand ? `Marca ${brand.name}` : '', icon: 'folder' },
    subcategory: { title: 'Asociar subcategoría', subtitle: category ? `Categoría ${category.name}` : '', icon: 'folder-plus' },
  }

  if (!loaded || !catalogs) {
    return (
      <View style={[styles.center, { flex: 1, justifyContent: 'center' }]}>
        <Spinner screen>
          <Text style={styles.centerText}>{loadingCollection ? 'CARGANDO COLECCIÓN...' : 'CARGANDO INFORMACIÓN...'}</Text>
        </Spinner>
        {catalogError && !manager.loadingCatalogs ? (
          <View style={[styles.warnBox, { marginHorizontal: 20, marginTop: 12 }]}>
            <Text style={styles.warnText}>No se pudo cargar parte de la información: {catalogError}</Text>
            <Button title="Reintentar" icon="refresh-cw" variant="add" onPress={() => load(true)} />
          </View>
        ) : null}
      </View>
    )
  }

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={sync} />}
      >
        <View style={styles.hero}>
          <View style={styles.heroTop}>
            <View style={styles.heroIcon}>
              <Feather name="folder" size={22} color={theme.onBrand} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.heroLabel}>COLECCIÓN ACTIVA</Text>
              <Text style={styles.heroName}>{collection.name}</Text>
              <Text style={styles.heroText}>
                {collection.description ? `${collection.description} · ` : ''}Código {collection.settings?.code ?? '—'}
              </Text>
              <Text style={styles.heroText} numberOfLines={1}>
                Vigencia {formatDate(collection.settings?.start_date)} — {formatDate(collection.settings?.end_date)}
              </Text>
            </View>
            <Pressable style={styles.more} onPress={() => setMenu(true)} accessibilityLabel="Más acciones">
              <Feather name="more-horizontal" size={20} color={theme.gray700} />
            </Pressable>
          </View>
          <View style={styles.divider} />
          <CollectionProgress sheets={allSheets} title="AVANCE · FICHAS CARGADAS" />
          {canSave && draftCount > 0 ? (
            <View style={styles.saveBox}>
              <Text style={styles.saveText}>
                {draftCount} {draftCount === 1 ? 'ficha con cambios sin guardar' : 'fichas con cambios sin guardar'}
              </Text>
              <Button variant="success" icon="save" title="Guardar cambios" loading={savingAll} onPress={saveAll} />
            </View>
          ) : null}
        </View>

        {catalogError ? (
          <View style={styles.warnBox}>
            <Text style={styles.warnText}>No se pudo cargar parte de la información: {catalogError}</Text>
            <Button title="Reintentar" icon="refresh-cw" variant="add" onPress={sync} />
          </View>
        ) : null}

        {/* Marcas */}
        <View>
          <Level icon="bookmark" title="Marcas" hint={`${tree.length} en la colección`} />
          {tree.length === 0 ? <Text style={[styles.emptyText, { textAlign: 'left', marginBottom: 8 }]}>No hay marcas en esta colección. Asocia una desde el menú de acciones.</Text> : null}
          <ChipRow
            options={tree.map((item) => {
              const subs = item.categories.flatMap((c) => c.subcategories)
              return { value: item.id, label: item.name, count: totalOf(subs), alert: anyFailed(subs.flatMap(sheetsOf)) }
            })}
            value={brand?.id}
            onChange={chooseBrand}
            onAdd={canSave ? () => openPicker('brand') : undefined}
            addLabel="Asociar marca"
          />
        </View>

        {/* Categorías */}
        {brand ? (
          <View>
            <Level icon="folder" title={`Categorías de ${brand.name}`} />
            {brand.categories.length === 0 ? <Text style={[styles.emptyText, { textAlign: 'left', marginBottom: 8 }]}>Esta marca aún no tiene categorías asociadas.</Text> : null}
            <ChipRow
              options={brand.categories.map((item) => {
                return { value: item.id, label: item.name, count: totalOf(item.subcategories), alert: anyFailed(item.subcategories.flatMap(sheetsOf)) }
              })}
              value={category?.id}
              onChange={chooseCategory}
              onAdd={canSave ? () => openPicker('category') : undefined}
              addLabel="Asociar categoría"
            />
          </View>
        ) : null}

        {/* Subcategorías */}
        {category ? (
          <View>
            <Level icon="folder-plus" title="Subcategorías" />
            <ChipRow
              options={[
                { value: ALL, label: 'Todas', count: totalOf(category.subcategories), alert: anyFailed(categorySheets) },
                ...category.subcategories.map((item) => ({ value: item.id, label: item.name, count: item.total, alert: anyFailed(item.sheets) })),
              ]}
              value={subcategoryId}
              onChange={setSubcategoryId}
              onAdd={canSave ? () => openPicker('subcategory') : undefined}
              addLabel="Asociar subcategoría"
            />
          </View>
        ) : null}

        {/* Fichas técnicas */}
        {category ? (
          <View style={styles.list}>
            <Level icon="file-text" title="Fichas técnicas" />
            <SearchInput placeholder="Buscar por referencia o código..." onSearch={setQuery} delay={250} />
            <Text style={styles.count}>
              {visibleSheets.length} {visibleSheets.length === 1 ? 'ficha' : 'fichas'}
              {subcategory ? ` en ${subcategory.name}` : ` en ${category.name}`}
            </Text>
            {sheetsLoading || (loadingSheets && visibleSheets.length === 0) ? (
              <View style={styles.center}>
                <Spinner screen>
                  <Text style={styles.centerText}>CARGANDO FICHAS...</Text>
                </Spinner>
              </View>
            ) : visibleSheets.length === 0 ? (
              <View style={styles.center}>
                <Feather name="file-text" size={40} color={theme.gray300} />
                <Text style={styles.emptyTitle}>{query ? 'Sin coincidencias' : 'Sin fichas técnicas'}</Text>
                <Text style={styles.emptyText}>
                  {query ? 'Prueba con otra referencia o código.' : canSave ? (subcategory ? 'Toca el botón + para crear la primera ficha.' : 'Elige una subcategoría y toca + para crear una ficha.') : 'Esta ubicación todavía no tiene fichas.'}
                </Text>
              </View>
            ) : (
              visibleSheets.map((sheet) => (
                <SheetCard
                  key={sheet.id}
                  sheet={sheet}
                  catalogs={catalogs}
                  canEdit={canSave}
                  original={manager.getSheet(sheet.id)}
                  onChange={(updater) => manager.setDraft(sheet.id, updater(sheet))}
                  pending={!!drafts[sheet.id]}
                  hasErrors={failed(sheet)}
                  error={errors[sheet.id]}
                  onPress={canSave ? () => setSelectedSheet(sheet) : undefined}
                />
              ))
            )}
          </View>
        ) : brand ? (
          <Text style={styles.emptyText}>Elige una categoría para ver sus subcategorías y fichas técnicas.</Text>
        ) : null}
      </ScrollView>

      {canSave && category ? <Fab label="Nueva ficha técnica" onPress={newSheet} /> : null}

      <ActionSheet visible={menu} onClose={() => setMenu(false)} title={collection.name} subtitle="Acciones de la colección" actions={menuActions} />

      <ActionSheet
        visible={!!selectedSheet}
        onClose={() => setSelectedSheet(null)}
        title={selectedSheet ? sheetReference(selectedSheet) || 'Ficha técnica' : ''}
        subtitle={selectedSheet ? [selectedSheet.product?.subcategory?.name, selectedSheet.status].filter(Boolean).join(' · ') : ''}
        actions={sheetActions(selectedSheet)}
      />

      <PickerSheet
        visible={!!reassign}
        onClose={() => setReassign(null)}
        title={reassign?.step === 'subcategory' ? 'Subcategoría asociada' : 'Categoría asociada'}
        subtitle={
          reassign
            ? reassign.step === 'subcategory'
              ? `Categoría ${reassign.category?.name} · ficha ${sheetReference(reassign.sheet) || 'nueva'}`
              : `Colección ${collection.name} · marca ${reassign.sheet.product?.trademark?.name ?? ''}`
            : ''
        }
        icon={reassign?.step === 'subcategory' ? 'folder-plus' : 'folder'}
        options={reassign?.step === 'subcategory' ? (reassign.options ?? []) : (catalogs?.categories ?? [])}
        loading={reassign?.step === 'subcategory' && !reassign.options}
        empty="No hay opciones disponibles"
        onSelect={reassign?.step === 'subcategory' ? chooseReassignSubcategory : chooseReassignCategory}
      />

      <PickerSheet
        visible={!!picker}
        onClose={() => setPicker(null)}
        title={pickerTitles[picker]?.title ?? ''}
        subtitle={pickerTitles[picker]?.subtitle}
        icon={pickerTitles[picker]?.icon}
        options={pickerOptions}
        loading={picker === 'subcategory' && subOptions === null}
        empty="No hay más opciones para asociar"
        onSelect={associate}
      />
    </View>
  )
}

export default CollectionScreen
