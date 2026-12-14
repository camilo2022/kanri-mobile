import { useCallback, useEffect, useMemo, useState } from 'react'
import { Pressable, RefreshControl, Text, TextInput, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import Spinner from '../../../../components/Spinner'
import { useAuth } from '../../../../context/AuthContext'
import { useConfirm } from '../../../../context/ConfirmContext'
import { useToast } from '../../../../context/ToastContext'
import { usePageAction } from '../../../../context/ChromeContext'
import { useStyles, useTheme } from '../../../../theme/ThemeContext'
import { font } from '../../../../theme/fonts'
import { cardShadow, radius, NAV_SPACE } from '../../../../theme/layout'
import Button from '../../../../components/Button'
import EmptyState from '../../../../components/EmptyState'
import MultiSelectField from '../../../../components/MultiSelectField'
import StatusPill from '../../../../components/StatusPill'
import BuildersService from '../../../../services/builders.service'
import ProductsService from '../../../../services/products.service'
import TrademarksService from '../../../../services/trademarks.service'
import FormScreen, { FormScroll } from '../../../../components/FormScreen'
import { changedFields, isEmpty, isNoChanges, NO_CHANGES_MESSAGE, noChangesMessage } from '../../../../utils/changedFields'

/**
 * Gestión de Constructor (/management/production/builders), la "G. del Constructor" de la web
 * (ModalBuilderCurveProgramationManagement.js). Un constructor reparte un total de unidades entre las tallas con
 * porcentajes, y aplica a unas marcas (con las mismas tallas), y opcionalmente a categorías y subcategorías. Arriba el
 * formulario (crear o editar) y abajo los constructores configurados, con Editar y Eliminar. Rutas /cache/builders.
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingTop: 12, paddingBottom: 60 + NAV_SPACE, gap: 14 },
  card: { backgroundColor: t.surface, borderRadius: radius.card, padding: 16, ...cardShadow },
  cardEditing: { borderWidth: 1.5, borderColor: t.blue },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  title: { flex: 1, fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
  selectAll: { alignSelf: 'flex-end', marginTop: -8, marginBottom: 10, paddingVertical: 6, paddingHorizontal: 4 },
  selectAllText: { fontFamily: font.poppinsSemi, fontSize: 12, color: t.blue },
  hint: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginBottom: 10 },
  empty: { borderRadius: 12, backgroundColor: t.surfaceAlt, padding: 12, marginBottom: 12 },
  emptyText: { fontFamily: font.inter, fontSize: 13, color: t.textMuted, textAlign: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 12 },
  cell: { width: 70, alignItems: 'center', gap: 4 },
  cellLabel: { fontFamily: font.poppinsSemi, fontSize: 12, color: t.gray600 },
  cellInput: { width: 70, height: 44, borderRadius: radius.input, borderWidth: 1.5, borderColor: t.border, backgroundColor: t.surfaceAlt, textAlign: 'center', fontFamily: font.montserrat, fontSize: 15, color: t.textEmphasis },
  totalRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  totalLabel: { fontFamily: font.interSemi, fontSize: 13, color: t.gray700 },
  error: { fontFamily: font.inter, fontSize: 12, color: t.danger, marginBottom: 8 },
  actions: { flexDirection: 'row', gap: 10 },
  section: { fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
  itemHead: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingBottom: 10, marginBottom: 10, borderBottomWidth: 1, borderBottomColor: t.border },
  itemTitle: { flex: 1, fontFamily: font.poppinsSemi, fontSize: 13, color: t.gray700 },
  iconButton: { width: 40, height: 40, borderRadius: 10, borderWidth: 1, borderColor: t.border, alignItems: 'center', justifyContent: 'center' },
  groupLabel: { fontFamily: font.interBold, fontSize: 11, letterSpacing: 0.5, color: t.gray500, marginTop: 6, marginBottom: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  percentages: { fontFamily: font.inter, fontSize: 13, color: t.gray700 },
  center: { alignItems: 'center', paddingVertical: 48, gap: 10 },
  centerText: { fontFamily: font.montserratBold, fontSize: 11, letterSpacing: 1.5, color: t.gray500 },
})

const errorMessage = (failure, fallback) => failure?.error?.message ?? failure?.message ?? fallback
const sizesKey = (trademark) => (trademark?.sizes ?? []).map((size) => String(typeof size === 'object' ? size.id : size)).sort().join(',')
// Combinaciones marca[:categoría[:subcategoría]] de un constructor, para detectar repetidos (igual que la web)
const indexKeys = (trademarkIds, categoryIds, subcategories) =>
  trademarkIds.flatMap((trademarkId) => {
    if (!categoryIds.length) return [`${trademarkId}`]
    return categoryIds.flatMap((categoryId) => {
      const chosen = subcategories.filter((sub) => String(sub.categoryId) === String(categoryId))
      return chosen.length ? chosen.map((sub) => `${trademarkId}:${categoryId}:${sub.id}`) : [`${trademarkId}:${categoryId}`]
    })
  })

const DUPLICATES = {
  1: ['trademark_ids', 'Ya existe un constructor para una de las marcas seleccionadas.'],
  2: ['category_ids', 'Ya existe un constructor para una de las combinaciones de marca y categoría seleccionadas.'],
  3: ['subcategory_ids', 'Ya existe un constructor para una de las combinaciones seleccionadas.'],
}

// Porcentajes comparables sin importar el orden ni si vienen como texto o número
const percentageEntries = (percentages) =>
  JSON.stringify(
    Object.entries(percentages ?? {})
      .map(([size, percentage]) => [String(size), Number(percentage)])
      .sort(([a], [b]) => a.localeCompare(b)),
  )

// Al editar solo se manda lo que cambió respecto al constructor guardado (como la web)
const builderChanges = (payload, builder) => {
  const changes = changedFields(
    { trademark_id: payload.trademark_id, category_id: payload.category_id, subcategory_id: payload.subcategory_id },
    {
      trademark_id: (builder?.trademarks ?? []).map((item) => item.id),
      category_id: (builder?.categories ?? []).map((item) => item.id),
      subcategory_id: (builder?.subcategories ?? []).map((item) => item.id),
    },
  )
  const stored = Object.fromEntries((builder?.percentages ?? []).map((item) => [item.size?.id ?? item.size_id, item.percentage]))
  if (percentageEntries(payload.percentages) !== percentageEntries(stored)) changes.percentages = payload.percentages
  return changes
}

const EMPTY_FORM = { editingId: null, trademarks: [], categories: [], subcategories: [], percentages: {} }

const BuildersScreen = () => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const toast = useToast()
  const confirm = useConfirm()
  const { can } = useAuth()
  const canStore = can('cache.builders.store')
  const canUpdate = can('cache.builders.update')
  const canDelete = can('cache.builders.delete')

  const [builders, setBuilders] = useState([])
  const [trademarks, setTrademarks] = useState([])
  const [categories, setCategories] = useState([])
  // Subcategorías de las categorías elegidas, cada una con la categoría de la que se pidió
  const [subcategoryPool, setSubcategoryPool] = useState([])
  const [loadingSubcategories, setLoadingSubcategories] = useState(false)
  const [form, setForm] = useState(EMPTY_FORM)
  const [errors, setErrors] = useState({})
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [saving, setSaving] = useState(false)

  usePageAction('Gestión de Constructor')

  const fetchBuilders = useCallback(() => BuildersService.all().then((body) => body.data?.builders ?? []), [])

  useEffect(() => {
    let active = true
    Promise.all([
      fetchBuilders(),
      TrademarksService.all().then((body) => body.data?.trademarks ?? []),
      ProductsService.categories().then((body) => body.data?.categories ?? []),
    ])
      .then(([list, brands, cats]) => {
        if (!active) return
        setBuilders(list)
        setTrademarks(brands)
        setCategories(cats)
      })
      .catch((failure) => {
        if (active) toast.error(errorMessage(failure, 'No se pudieron cargar los constructores'))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [fetchBuilders, toast])

  const reload = useCallback(() => {
    setRefreshing(true)
    fetchBuilders()
      .then(setBuilders)
      .catch((failure) => toast.error(errorMessage(failure, 'No se pudieron cargar los constructores')))
      .finally(() => setRefreshing(false))
  }, [fetchBuilders, toast])

  // Como la web: elegida una marca, solo se ofrecen las marcas con exactamente las mismas tallas
  const trademarkOptions = useMemo(() => {
    const first = trademarks.find((item) => String(item.id) === String(form.trademarks[0]))
    const list = first ? trademarks.filter((item) => sizesKey(item) === sizesKey(first)) : trademarks
    return list.map((item) => ({ label: item.name, value: item.id }))
  }, [trademarks, form.trademarks])
  const categoryOptions = useMemo(() => categories.map((item) => ({ label: item.name, value: item.id })), [categories])
  const subcategoryOptions = useMemo(() => subcategoryPool.map((item) => ({ label: item.name, value: item.id })), [subcategoryPool])

  // Tallas de las marcas elegidas (sin repetir)
  const availableSizes = useMemo(() => {
    const map = new Map()
    trademarks
      .filter((item) => form.trademarks.some((id) => String(id) === String(item.id)))
      .forEach((item) =>
        (item.sizes ?? []).forEach((size) => {
          const key = typeof size === 'object' ? size.id : size
          if (!map.has(key)) map.set(key, { key, label: typeof size === 'object' ? size.name : size })
        }),
      )
    return [...map.values()]
  }, [trademarks, form.trademarks])

  const total = availableSizes.reduce((sum, size) => sum + (Number(form.percentages[size.key]) || 0), 0)
  const rounded = Math.round(total)
  const totalTone = rounded === 100 ? 'success' : rounded > 100 ? 'danger' : 'warning'

  const loadSubcategories = async (categoryIds) => {
    if (categoryIds.length === 0) {
      setSubcategoryPool([])
      return []
    }
    setLoadingSubcategories(true)
    try {
      const responses = await Promise.all(
        categoryIds.map((categoryId) =>
          ProductsService.subcategories(categoryId).then((body) => (body.data?.subcategories ?? []).map((sub) => ({ ...sub, category_id: sub.category_id ?? categoryId }))),
        ),
      )
      const unique = [...new Map(responses.flat().map((sub) => [sub.id, sub])).values()]
      setSubcategoryPool(unique)
      return unique
    } catch (failure) {
      toast.error(errorMessage(failure, 'No se pudieron cargar las subcategorías'))
      return []
    } finally {
      setLoadingSubcategories(false)
    }
  }

  const chooseTrademarks = (values) => setForm((prev) => ({ ...prev, trademarks: values }))
  const chooseCategories = async (values) => {
    const pool = await loadSubcategories(values)
    // Las subcategorías de una categoría quitada se quitan también
    setForm((prev) => ({ ...prev, categories: values, subcategories: prev.subcategories.filter((id) => pool.some((sub) => sub.id === id)) }))
  }
  const chooseSubcategories = (values) => setForm((prev) => ({ ...prev, subcategories: values }))
  const toggleAll = (options, current, choose) => choose(current.length === options.length ? [] : options.map((item) => item.value))

  const setPercentage = (sizeKey, text) => {
    if (!/^\d*$/.test(text)) return
    const value = Math.max(0, Math.min(100, Number(text) || 0))
    setForm((prev) => ({ ...prev, percentages: { ...prev.percentages, [sizeKey]: value } }))
  }

  const reset = () => {
    setForm(EMPTY_FORM)
    setSubcategoryPool([])
    setErrors({})
  }

  const edit = async (builder) => {
    setErrors({})
    const categoryIds = (builder.categories ?? []).map((item) => item.id)
    setForm({
      editingId: builder.id,
      trademarks: (builder.trademarks ?? []).map((item) => item.id),
      categories: categoryIds,
      subcategories: (builder.subcategories ?? []).map((item) => item.id),
      percentages: Object.fromEntries((builder.percentages ?? []).map((item) => [item.size?.id ?? item.size_id, item.percentage])),
    })
    await loadSubcategories(categoryIds)
  }

  const submit = async () => {
    // Un constructor no puede repetir una combinación que ya tiene otro (la web lo valida antes de enviar)
    const taken = new Set(
      builders
        .filter((builder) => builder.id !== form.editingId)
        .flatMap((builder) =>
          indexKeys(
            (builder.trademarks ?? []).map((item) => item.id),
            (builder.categories ?? []).map((item) => item.id),
            (builder.subcategories ?? []).map((item) => ({ id: item.id, categoryId: item.category?.[0]?.id })),
          ),
        ),
    )
    const repeated = indexKeys(
      form.trademarks,
      form.categories,
      form.subcategories.map((id) => ({ id, categoryId: subcategoryPool.find((sub) => sub.id === id)?.category_id })),
    ).find((key) => taken.has(key))
    if (repeated) {
      const [field, message] = DUPLICATES[repeated.split(':').length]
      setErrors({ [field]: [message] })
      return
    }
    // Solo se envían las tallas de las marcas elegidas (la web arma el mapa con esas tallas)
    const payload = {
      id: form.editingId,
      trademark_id: form.trademarks,
      category_id: form.categories,
      subcategory_id: form.subcategories,
      percentages: Object.fromEntries(availableSizes.map((size) => [size.key, Number(form.percentages[size.key]) || 0])),
    }
    const changes = form.editingId ? builderChanges(payload, builders.find((builder) => builder.id === form.editingId)) : null
    if (form.editingId && isEmpty(changes)) {
      toast.info(NO_CHANGES_MESSAGE)
      return
    }
    setSaving(true)
    try {
      if (form.editingId) {
        await BuildersService.update(form.editingId, changes)
        toast.success('Constructor editado correctamente')
      } else {
        await BuildersService.store(payload)
        toast.success('Constructor creado correctamente')
      }
      reset()
      reload()
    } catch (failure) {
      // «Sin cambios» / «sin campos» (llave fields) es un aviso, no un error
      if (isNoChanges(failure)) {
        toast.info(noChangesMessage(failure))
        return
      }
      setErrors(failure?.errors ?? {})
      toast.error(errorMessage(failure, 'No se pudo guardar el constructor'))
    } finally {
      setSaving(false)
    }
  }

  const remove = async (builder) => {
    const ok = await confirm({
      icon: 'warning',
      title: 'Eliminar Constructor',
      message: 'Se eliminará el constructor. La información ingresada será eliminada.',
      question: '¿Deseas continuar?',
      confirmText: 'Sí, eliminar',
      cancelText: 'Cancelar',
      danger: true,
    })
    if (!ok) return
    try {
      await BuildersService.remove(builder.id)
      toast.success('Constructor eliminado correctamente')
      if (form.editingId === builder.id) reset()
      reload()
    } catch (failure) {
      toast.error(errorMessage(failure, 'No se pudo eliminar el constructor'))
    }
  }

  const fieldErrors = (...keys) => keys.flatMap((key) => errors[key] ?? []).map(String)
  const canSubmit = form.editingId ? canUpdate : canStore

  if (loading) {
    return (
      <View style={styles.center}>
        <Spinner screen>
          <Text style={styles.centerText}>CARGANDO DATOS...</Text>
        </Spinner>
      </View>
    )
  }

  return (
    <FormScreen>
      <FormScroll contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={reload} />}>
        {canSubmit ? (
          <View style={[styles.card, form.editingId && styles.cardEditing]}>
            <View style={styles.head}>
              <Feather name={form.editingId ? 'edit-2' : 'plus-square'} size={16} color={theme.navyText} />
              <Text style={styles.title}>{form.editingId ? 'Editar constructor' : 'Nuevo constructor'}</Text>
            </View>

            <MultiSelectField icon="tag" label="Marca(s)" required value={form.trademarks} onChange={chooseTrademarks} options={trademarkOptions} placeholder="Seleccionar marca(s)..." errors={fieldErrors('trademark_id', 'trademark_ids')} />

            <MultiSelectField icon="layers" label="Categoría(s)" value={form.categories} onChange={chooseCategories} options={categoryOptions} placeholder="Seleccionar categoría(s)..." errors={fieldErrors('category_id', 'category_ids')} />
            {categoryOptions.length ? (
              <Pressable style={styles.selectAll} onPress={() => toggleAll(categoryOptions, form.categories, chooseCategories)} accessibilityRole="button">
                <Text style={styles.selectAllText}>{form.categories.length === categoryOptions.length ? 'Quitar todo' : 'Seleccionar todo'}</Text>
              </Pressable>
            ) : null}

            {form.categories.length === 0 ? (
              <Text style={styles.hint}>Subcategorías: primero selecciona una categoría.</Text>
            ) : loadingSubcategories ? (
              <Text style={styles.hint}>Cargando subcategorías...</Text>
            ) : (
              <>
                <MultiSelectField icon="grid" label="Subcategoría(s)" value={form.subcategories} onChange={chooseSubcategories} options={subcategoryOptions} placeholder="Seleccionar subcategoría(s)..." errors={fieldErrors('subcategory_id', 'subcategory_ids')} />
                {subcategoryOptions.length ? (
                  <Pressable style={styles.selectAll} onPress={() => toggleAll(subcategoryOptions, form.subcategories, chooseSubcategories)} accessibilityRole="button">
                    <Text style={styles.selectAllText}>{form.subcategories.length === subcategoryOptions.length ? 'Quitar todo' : 'Seleccionar todo'}</Text>
                  </Pressable>
                ) : null}
              </>
            )}

            {form.trademarks.length === 0 ? (
              <View style={styles.empty}>
                <Text style={styles.emptyText}>Selecciona al menos una marca para cargar las tallas y sus porcentajes.</Text>
              </View>
            ) : availableSizes.length === 0 ? (
              <View style={styles.empty}>
                <Text style={styles.emptyText}>Las marcas seleccionadas no tienen tallas asociadas.</Text>
              </View>
            ) : (
              <>
                <Text style={styles.groupLabel}>PORCENTAJE POR TALLA (%)</Text>
                <View style={styles.grid}>
                  {availableSizes.map((size) => (
                    <View key={size.key} style={styles.cell}>
                      <Text style={styles.cellLabel}>{size.label}</Text>
                      <TextInput
                        style={styles.cellInput}
                        keyboardType="number-pad"
                        value={Number(form.percentages[size.key]) ? String(form.percentages[size.key]) : ''}
                        placeholder="0"
                        placeholderTextColor={theme.gray400}
                        onChangeText={(text) => setPercentage(size.key, text)}
                        accessibilityLabel={`Porcentaje talla ${size.label}`}
                      />
                    </View>
                  ))}
                </View>
                <View style={styles.totalRow}>
                  <Text style={styles.totalLabel}>Total</Text>
                  <StatusPill label={`${total}%`} tone={totalTone} size="md" />
                  {rounded !== 100 ? <Text style={styles.hint}>Debe sumar exactamente 100%.</Text> : null}
                </View>
              </>
            )}

            {fieldErrors('percentages').map((message, index) => (
              <Text key={index} style={styles.error}>
                {message}
              </Text>
            ))}

            <View style={styles.actions}>
              {form.editingId ? <Button variant="light" title="Cancelar" onPress={reset} disabled={saving} style={{ flex: 1 }} /> : null}
              <Button
                variant="save"
                icon="save"
                title={form.editingId ? 'Actualizar' : 'Guardar'}
                loading={saving}
                disabled={rounded !== 100}
                onPress={submit}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        ) : null}

        <Text style={styles.section}>Constructores configurados ({builders.length})</Text>
        {builders.length === 0 ? (
          <EmptyState icon="sliders" title="No hay constructores" text="Aún no hay constructores de curva configurados." compact />
        ) : (
          builders.map((builder, index) => (
            <View key={builder.id ?? index} style={[styles.card, form.editingId === builder.id && styles.cardEditing]}>
              <View style={styles.itemHead}>
                <Text style={styles.itemTitle}>Constructor #{index + 1}</Text>
                {canUpdate ? (
                  <Pressable style={styles.iconButton} onPress={() => edit(builder)} accessibilityRole="button" accessibilityLabel="Editar constructor">
                    <Feather name="edit-2" size={16} color={theme.navyText} />
                  </Pressable>
                ) : null}
                {canDelete ? (
                  <Pressable style={styles.iconButton} onPress={() => remove(builder)} accessibilityRole="button" accessibilityLabel="Eliminar constructor">
                    <Feather name="trash-2" size={16} color={theme.danger} />
                  </Pressable>
                ) : null}
              </View>
              <Text style={styles.groupLabel}>MARCAS</Text>
              <View style={styles.chips}>
                {(builder.trademarks ?? []).map((item) => (
                  <StatusPill key={item.id} label={item.name} tone="info" dot={false} />
                ))}
              </View>
              <Text style={styles.groupLabel}>CATEGORÍAS</Text>
              <View style={styles.chips}>
                {(builder.categories ?? []).length ? (
                  builder.categories.map((item) => <StatusPill key={item.id} label={item.name} tone="gray" dot={false} />)
                ) : (
                  <Text style={styles.percentages}>Todas</Text>
                )}
              </View>
              <Text style={styles.groupLabel}>SUBCATEGORÍAS</Text>
              <View style={styles.chips}>
                {(builder.subcategories ?? []).length ? (
                  builder.subcategories.map((item) => <StatusPill key={item.id} label={item.name} tone="purple" dot={false} />)
                ) : (
                  <Text style={styles.percentages}>Todas</Text>
                )}
              </View>
              <Text style={styles.groupLabel}>DISTRIBUCIÓN DE PORCENTAJES</Text>
              <Text style={styles.percentages}>
                {(builder.percentages ?? []).length
                  ? builder.percentages.map((item) => `${item.size?.name ?? item.size?.description ?? '-'}: ${item.percentage}%`).join('  ·  ')
                  : 'Sin porcentajes registrados'}
              </Text>
            </View>
          ))
        )}
      </FormScroll>
    </FormScreen>
  )
}

export default BuildersScreen
