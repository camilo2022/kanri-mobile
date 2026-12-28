import { useEffect, useMemo, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import Spinner from '../../components/Spinner'
import { useRouter } from 'expo-router'
import Feather from '@expo/vector-icons/Feather'
import { useRouteParams } from '../../navigation/params'
import { useAuth } from '../../context/AuthContext'
import { useConfirm } from '../../context/ConfirmContext'
import { usePageAction } from '../../context/ChromeContext'
import { useToast } from '../../context/ToastContext'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius, NAV_SPACE } from '../../theme/layout'
import Button from '../../components/Button'
import PageCard from '../../components/PageCard'
import ImagePickerField from '../../components/ImagePickerField'
import { DateField, InputField, SelectField, SwitchField } from '../../components/forms'
import PickerSheet from '../collectionManagement/PickerSheet'
import ProductionOrdersService from '../../services/productionOrders.service'
import ProductsService from '../../services/products.service'
import TransformationsService from '../../services/transformations.service'
import { DESTINATIONS, DESTINATION_LABELS, referenceOf, sizesOf, statusTone } from '../productionOrders/productionOrderModel'
import { SHEET_STATUSES_WITH_LOTS, buildDetails, cleanDecimal, cleanInteger, fieldMessages, headerOptions } from '../technicalSheets/sheetModel'
import DetailTree from '../technicalSheets/SheetDetailTree'
import useTechnicalSheetData from '../technicalSheets/useTechnicalSheetData'
import TransformationCurveSection from './TransformationCurveSection'
import PhotoActions from './PhotoActions'
import { emptyCurve, initialHeaderOf, trademarkOfReference } from './transformationModel'
import { buildReassignedOrigins, buildStorePayload, destinationRowsOf, photoValue, unshownErrors } from './transformationPayload'
import ProductionOrderReassignSheet from '../productionOrders/form/ProductionOrderReassignSheet'
import { originOptionsOf } from '../productionOrders/form/productionOrderReassignModel'
import FormScreen, { FormFooter, FormScroll } from '../../components/FormScreen'

/**
 * Nueva transformación (/products/orders/transformation/create). Parámetros por memoria: `id` = producto de la
 * ficha, `orderId` = orden de origen.
 *
 * Flujo igual que la web (transformations/Create.js, handleSubmit): la curva nueva se escribe libre o se trae con
 * "Reasignar Lote" (la hoja de reasignación de la orden, con la orden de origen ya elegida y la posibilidad de sumar
 * otras referencias). Todo va en un solo POST /technical_sheets/transformations/store con `reasigned_curve` y
 * `reassigned_origins`; el backend descuenta las unidades de los orígenes (ya no se edita la orden de origen aparte).
 *
 * Los errores 422 aparecen bajo el campo que indica la clave del backend (`product.code`, `technical_sheet.date`,
 * `technical_sheet.photo_d.file`...); lo que no tiene campo en pantalla sale en una lista al pie.
 */

// Catálogos y campos de la ficha que se muestran (las claves coinciden con las del backend)
const HEADER_FIELDS = [
  'code', 'date', 'status', 'collection_id', 'subgroup_id', 'garment_type_id', 'wash_tone_id', 'color_id',
  'waistband_type_id', 'measure_of_waistband', 'boot_type_id', 'yoke_type_id', 'back_type_id', 'number_of_buttons',
  'physical_sample', 'pattern_maker_id', 'observation', 'description',
]

const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 150 + NAV_SPACE },
  hero: { backgroundColor: t.surface, borderRadius: radius.card, padding: 16, gap: 6, marginBottom: 16, ...cardShadow },
  heroTitle: { fontFamily: font.montserratBold, fontSize: 17, color: t.textEmphasis },
  heroText: { fontFamily: font.inter, fontSize: 13, color: t.gray600 },
  trademark: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 12,
    backgroundColor: t.tertiaryBg,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 16,
  },
  trademarkText: { flex: 1, fontFamily: font.inter, fontSize: 13, color: t.gray600 },
  trademarkName: { fontFamily: font.montserratBold, color: t.textEmphasis },
  note: { fontFamily: font.inter, fontSize: 13, color: t.gray600, lineHeight: 19, marginBottom: 8 },
  supply: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: t.border },
  supplyTitle: { fontFamily: font.montserratBold, fontSize: 14, color: t.textEmphasis },
  supplyValue: { fontFamily: font.inter, fontSize: 13, color: t.textMuted, marginTop: 2 },
  message: { fontFamily: font.inter, fontSize: 12, color: t.danger, marginTop: 4 },
  notice: { borderRadius: 12, backgroundColor: t.tertiaryBg, borderWidth: 1, borderColor: t.danger, padding: 12, marginBottom: 14 },
  noticeText: { fontFamily: font.inter, fontSize: 13, color: t.textEmphasis, lineHeight: 19 },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: t.surface,
    borderTopWidth: 1,
    borderTopColor: t.border,
    paddingHorizontal: 12,
    paddingTop: 12,
  },
  center: { alignItems: 'center', paddingVertical: 48, gap: 12, paddingHorizontal: 24 },
  centerText: { fontFamily: font.montserratBold, fontSize: 11, letterSpacing: 1.5, color: t.gray500 },
  emptyText: { fontFamily: font.inter, fontSize: 13, color: t.textMuted, textAlign: 'center' },
  staraBox: { borderTopWidth: 1, borderTopColor: t.border, paddingTop: 10, marginBottom: 10 },
  section: { fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis, marginTop: 16, marginBottom: 8 },
})

const toError = (error) => error?.error?.message ?? error?.message ?? 'No se pudo cargar la transformación'
const messageOf = (error) => error?.message ?? error?.error?.message ?? 'No se pudo guardar la transformación'

const TransformationCreateScreen = () => {
  const { id: productId, orderId } = useRouteParams(['id', 'orderId'])
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const { can } = useAuth()
  const allowed = can('technical_sheets.transformations.store')
  // Ficha del producto, procesos, catálogos y tablas dinámicas (mismo hook que el editor de ficha)
  const data = useTechnicalSheetData(productId)

  const [loadingOrder, setLoadingOrder] = useState(true)
  const [origin, setOrigin] = useState(null)
  const [trademarks, setTrademarks] = useState([])
  const [categories, setCategories] = useState([])
  const [subcategories, setSubcategories] = useState({ categoryId: null, items: [] })
  const [form, setForm] = useState({ code: '', sheetCode: '', category_id: null, subcategory_id: null })
  const [tables, setTables] = useState(null)
  const [seeded, setSeeded] = useState(false)
  const [supplies, setSupplies] = useState({})
  const [photos, setPhotos] = useState({ D: null, T: null, previewD: null, previewT: null })
  const [picker, setPicker] = useState(null)
  const [curves, setCurves] = useState({ NACIONAL: {}, MEDELLIN: {}, STARA: {} })
  const [included, setIncluded] = useState({ NACIONAL: false, MEDELLIN: false, STARA: false })
  const [stara, setStara] = useState({ code: '' })
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  // "Reasignar Lote": orígenes guardados (null = sin reasignación) y la hoja con los productos (GET /products/all)
  const [reassignment, setReassignment] = useState(null)
  const [reassigning, setReassigning] = useState(false)
  const [products, setProducts] = useState(null)
  const [loadingProducts, setLoadingProducts] = useState(true)

  usePageAction('Transformación')

  // Orden de origen, marcas y categorías (la ficha, procesos y catálogos vienen del hook)
  useEffect(() => {
    // Sin permiso o sin parámetros no hay nada que cargar (useRouteParams manda al inicio si falta un id)
    if (!allowed || !productId || !orderId) return
    let active = true
    Promise.all([ProductionOrdersService.find(orderId), ProductsService.trademarks(), ProductsService.categories()])
      .then(([orderBody, trademarkBody, categoryBody]) => {
        if (!active) return
        setOrigin(orderBody?.data?.production_order ?? null)
        setTrademarks(trademarkBody?.data?.trademarks ?? [])
        setCategories(
          (categoryBody?.data?.categories ?? []).map((item) => ({ value: item.id, label: `${item.name} - ${item.description ?? ''}` })),
        )
      })
      .catch((error) => {
        if (active) toast.error(toError(error))
      })
      .finally(() => {
        if (active) setLoadingOrder(false)
      })
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId, orderId, allowed])

  // Productos con sus órdenes (como fetchProducts de la web): dicen si hay lotes para "Reasignar Lote"
  useEffect(() => {
    if (!allowed || !productId || !orderId) return
    let active = true
    ProductsService.all()
      .then((body) => {
        if (active) setProducts(body?.data?.products ?? [])
      })
      // Como la web (fetchProducts): si esta lista no llega no se avisa, la pantalla sigue; solo queda sin lotes para
      // reasignar
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingProducts(false)
      })
    return () => {
      active = false
    }
  }, [productId, orderId, allowed])

  // Cuando llega la ficha del producto: copia el encabezado, tablas, insumos y fotos (como la web). Se hace al
  // pintar (y no en un efecto) para que la primera pantalla ya salga con los datos
  if (!seeded && !data.loading && data.sheet) {
    setSeeded(true)
    // La categoría y la subcategoría nacen con las del producto de origen; el estado, solo si la ficha admite lotes
    setForm((prev) => ({
      ...prev,
      ...initialHeaderOf(data.sheet),
      status: SHEET_STATUSES_WITH_LOTS.includes(data.sheet.status) ? data.sheet.status : null,
      category_id: data.sheet.product?.subcategory?.category?.[0]?.id ?? null,
      subcategory_id: data.sheet.product?.subcategory_id ?? null,
    }))
    setTables(buildDetails(data.processes, data.sheet.technical_sheet_details ?? [], { washToneId: data.sheet.wash_tone_id }))
    const initialSupplies = {}
    ;(data.sheet.supplies ?? []).forEach((supply) => {
      const typeId = supply.supply_type?.[0]?.id
      if (typeId) initialSupplies[typeId] = supply
    })
    setSupplies(initialSupplies)
    setPhotos((prev) => ({ ...prev, D: data.sheet.photo_d ?? null, T: data.sheet.photo_t ?? null }))
  }

  // Catálogos de los selectdinamic sin dependencia (las tablas los necesitan al abrir)
  useEffect(() => {
    if (!tables) return
    const seen = new Set()
    Object.values(tables.details).forEach((detail) => {
      ;['dinamic', 'static'].forEach((type) => {
        const table = detail.settings?.[type]
        const fields = type === 'dinamic' ? (table?.body ?? []) : (table?.body ?? []).flat()
        fields.forEach((field) => {
          if (field.type === 'selectdinamic' && !field.param && !seen.has(field.model)) {
            seen.add(field.model)
            data.requestCatalog(field.model)
          }
        })
      })
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tables?.details])

  // Al cambiar de categoría se cargan sus subcategorías (la web hace lo mismo)
  useEffect(() => {
    if (!form.category_id) return
    const categoryId = form.category_id
    let active = true
    ProductsService.subcategories(categoryId)
      .then((body) => {
        if (!active) return
        const items = (body?.data?.subcategories ?? []).map((item) => ({
          value: item.id,
          label: `${item.name} - ${item.description ?? ''}`,
        }))
        setSubcategories({ categoryId, items })
      })
      .catch((error) => {
        if (active) toast.error(toError(error))
      })
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.category_id])

  const trademark = useMemo(() => trademarkOfReference(form.code, trademarks), [form.code, trademarks])
  const staraTrademark = useMemo(() => trademarkOfReference(stara.code, trademarks), [stara.code, trademarks])
  const sizes = useMemo(() => sizesOf(origin), [origin])
  const destinationSizes = useMemo(() => trademark?.sizes ?? [], [trademark])
  const options = useMemo(() => headerOptions(data.catalogs), [data.catalogs])
  const statusOptions = useMemo(() => data.sheetStatuses.filter((item) => SHEET_STATUSES_WITH_LOTS.includes(item)).map((item) => ({ value: item, label: item })), [data.sheetStatuses])
  // Como la web (useEffect de formData.sizes): si cambian las tallas de la marca detectada, la curva nueva se reinicia
  const sizesKey = destinationSizes.map((size) => size.id).join(',')
  const [curveSizesKey, setCurveSizesKey] = useState(sizesKey)
  if (curveSizesKey !== sizesKey) {
    setCurveSizesKey(sizesKey)
    setCurves({ NACIONAL: {}, MEDELLIN: {}, STARA: {} })
  }
  // targetProduct de la web: la referencia nueva con la subcategoría y la marca de la ficha original (filtran los lotes)
  const targetProduct = useMemo(
    () => ({
      id: form.code,
      code: form.code,
      subcategory_id: data.sheet?.product?.subcategory_id,
      trademark: data.sheet?.product?.trademark,
    }),
    [form.code, data.sheet],
  )
  const hasReassignableOrders = useMemo(
    () => !!origin && originOptionsOf(products ?? [], targetProduct, null, origin.id).length > 0,
    [products, targetProduct, origin],
  )
  const hasReassignment = !!reassignment
  const categoryLabel = categories.find((item) => item.value === form.category_id)?.label ?? ''
  const subcategoryLabel =
    (subcategories.categoryId === form.category_id ? subcategories.items : []).find((item) => item.value === form.subcategory_id)
      ?.label ?? ''
  // Código de producto de cada destino (como la web: NACIONAL y MEDELLIN usan la referencia nueva)
  const productCodes = { NACIONAL: form.code, MEDELLIN: form.code, STARA: stara.code }
  const canInclude = {
    NACIONAL: !!form.code,
    MEDELLIN: !!form.code,
    STARA: !!stara.code && !!staraTrademark,
  }

  const setField = (field, value) => setForm((prev) => ({ ...prev, [field]: value }))
  const setQuantity = (code, sizeId, value) =>
    setCurves((prev) => ({ ...prev, [code]: { ...emptyCurve(destinationSizes), ...prev[code], [sizeId]: value } }))
  const toggleInclude = (code) => setIncluded((prev) => ({ ...prev, [code]: !prev[code] }))
  const errorOf = (path) => fieldMessages(errors, path)

  // Un destino solo cuenta si además puede incluirse (si se borra el código Stara, deja de contar)
  const includedNow = {
    NACIONAL: included.NACIONAL && canInclude.NACIONAL,
    MEDELLIN: included.MEDELLIN && canInclude.MEDELLIN,
    STARA: included.STARA && canInclude.STARA,
  }

  // Opciones de referencia de la hoja de reasignación (NACIONAL/MEDELLIN la referencia nueva, STARA el código Stara)
  const mainOptions = form.code ? [{ label: form.code, value: form.code }] : []
  const staraOptions = stara.code && staraTrademark ? [{ label: stara.code, value: stara.code }] : []

  // Al guardar la reasignación: la curva nueva pasa a ser la suma de lo reasignado y se incluyen los destinos con referencia
  const saveReassignment = ({ origins, totals }) => {
    setReassignment({ origins })
    setCurves(
      Object.fromEntries(
        DESTINATIONS.map((code) => {
          const row = totals.find((item) => item.location === code)
          return [code, Object.fromEntries(destinationSizes.map((size) => [size.id, Number(row?.sizes?.[size.id]?.quantity || 0)]))]
        }),
      ),
    )
    setIncluded(Object.fromEntries(DESTINATIONS.map((code) => [code, !!totals.find((item) => item.location === code)?.product_id])))
    setReassigning(false)
  }

  // Payload del POST (se arma al guardar)
  const buildRequest = () => {
    const rows = destinationRowsOf({ curves, included: includedNow, productCodes, sizes: destinationSizes })
    return buildStorePayload({
      sheetId: data.sheet?.id,
      sheet: {
        // El código de la ficha es el que escribe el usuario; el de producto va aparte (product.code)
        form: { ...form, code: form.sheetCode },
        details: tables.details,
        dinamicValues: tables.dinamicValues,
        staticValues: tables.staticValues,
        supplies,
        photoD: photos.D,
        photoT: photos.T,
      },
      productCode: form.code,
      trademarkId: trademark?.id ?? null,
      subcategoryId: form.subcategory_id,
      reassignedOrigins: hasReassignment ? buildReassignedOrigins(reassignment.origins, destinationSizes) : [],
      rows,
      stara: includedNow.STARA && staraTrademark ? { code: stara.code, trademark_id: staraTrademark.id } : null,
    })
  }

  const save = async () => {
    const ok = await confirm({
      icon: 'question',
      title: 'Crear Transformación',
      message: 'Se guardará la información de la transformación de la referencia en el sistema.',
      question: '¿Deseas continuar?',
      confirmText: 'Sí, crear',
      cancelText: 'Cancelar',
    })
    if (!ok) {
      toast.info('Acción cancelada')
      return
    }
    setSaving(true)
    setErrors({})
    try {
      const response = await TransformationsService.store(buildRequest())
      toast.success(response?.message ?? 'Transformación creada')
      router.back()
    } catch (error) {
      if (error?.errors) setErrors(error.errors)
      toast.error(messageOf(error))
      setSaving(false)
    }
  }

  // Foto nueva: se guarda el archivo; el nombre <código>-D/-T se pone al guardar, cuando ya hay código
  const pickPhoto = (which, asset) => {
    setPhotos((prev) => ({
      ...prev,
      [which]: photoValue(asset.file),
      [which === 'D' ? 'previewD' : 'previewT']: asset.uri,
    }))
  }

  // "Quitar foto cargada" de la web: vuelve a la foto original de la ficha del producto
  const revertPhoto = (which) => {
    const original = which === 'D' ? (data.sheet?.photo_d ?? null) : (data.sheet?.photo_t ?? null)
    setPhotos((prev) => ({ ...prev, [which]: original, [which === 'D' ? 'previewD' : 'previewT']: null }))
  }

  const supplyTypes = data.catalogs.supplyTypes ?? []
  const supplyPicker = picker ? supplyTypes.find((type) => type.id === picker.typeId) : null

  if (!allowed) {
    return (
      <View style={styles.center}>
        <Feather name="lock" size={40} color={theme.gray400} />
        <Text style={styles.emptyText}>No tienes permiso para crear transformaciones.</Text>
      </View>
    )
  }

  if ((loadingOrder || data.loading) && !tables) {
    return (
      <View style={styles.center}>
        <Spinner screen>
          <Text style={styles.centerText}>CARGANDO DATOS...</Text>
        </Spinner>
      </View>
    )
  }

  if (!origin) {
    return (
      <View style={styles.center}>
        <Feather name="alert-circle" size={40} color={theme.gray400} />
        <Text style={styles.emptyText}>No se encontró la orden de origen.</Text>
      </View>
    )
  }

  if (!data.sheet || !tables) {
    return (
      <View style={styles.center}>
        <Feather name="alert-circle" size={40} color={theme.gray400} />
        <Text style={styles.emptyText}>{data.error ?? 'El producto no tiene ficha técnica para copiar.'}</Text>
      </View>
    )
  }

  const shownKeys = [
    'product.code',
    'product.subcategory_id',
    'product.trademark_id',
    'product_stara.code',
    'product_stara.trademark_id',
    'product_stara.subcategory_id',
    'reasigned_curve',
    'reassigned_origins',
    ...HEADER_FIELDS.map((field) => `technical_sheet.${field}`),
    'technical_sheet.photo_d.file',
    'technical_sheet.photo_t.file',
  ]
  // Errores de la curva: los de cada destino van en su tarjeta (como los avisos por fila de la web); el resto, al pie
  // de la sección de curva
  const destinationErrors = { NACIONAL: [], MEDELLIN: [], STARA: [] }
  const curveErrors = []
  Object.entries(errors ?? {}).forEach(([key, messages]) => {
    const list = Array.isArray(messages) ? messages : [messages]
    if (key.startsWith('production_order_details.')) {
      const code = key.split('.').find((part) => DESTINATIONS.includes(part))
      if (code) destinationErrors[code].push(...list)
      else curveErrors.push(...list)
    } else if (key.startsWith('production_order.') || key === 'reasigned_curve' || key.startsWith('reassigned_origins')) {
      curveErrors.push(...list)
    }
  })
  const isShown = (key) =>
    shownKeys.includes(key) ||
    key.startsWith('reassigned_origins') ||
    key.startsWith('supply.') ||
    key.startsWith('technical_sheet_details.') ||
    key.startsWith('production_order_details.') ||
    key.startsWith('production_order.')
  const otherErrors = unshownErrors(errors, Object.keys(errors ?? {}).filter(isShown))

  const field = (name) => `technical_sheet.${name}`
  const numericValue = (value) => (value === null || value === undefined ? '' : String(value))

  return (
    <FormScreen>
      <FormScroll contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <Text style={styles.heroTitle}>Origen: {origin.consecutive || `#${origin.id}`}</Text>
          <Text style={styles.heroText}>
            {referenceOf(origin)} · Lote {origin.cut || '-'} · {sizes.length} tallas
          </Text>
        </View>

        <PageCard title="Referencia nueva">
          <InputField
            icon="tag"
            label="Código de la referencia"
            required
            upper
            value={form.code}
            onChangeText={(value) => setField('code', value)}
            errors={errorOf('product.code')}
            placeholder="Ej: BO1234"
          />
          <View style={styles.trademark}>
            <Feather name="award" size={16} color={theme.gray500} />
            {trademark ? (
              <Text style={styles.trademarkText}>
                Marca <Text style={styles.trademarkName}>{trademark.name}</Text>
                {trademark.group?.[0]?.name ? ` · Grupo ${trademark.group[0].name}` : ''}
              </Text>
            ) : (
              <Text style={styles.trademarkText}>
                {form.code ? 'Ninguna marca (o más de una) coincide con este código.' : 'La marca se detecta con el código.'}
              </Text>
            )}
          </View>
          {errorOf('product.trademark_id').length ? (
            <Text style={[styles.message, { marginTop: -10, marginBottom: 12 }]}>{errorOf('product.trademark_id').join(' ')}</Text>
          ) : null}
          <SelectField
            icon="layers"
            label="Categoría"
            required
            value={form.category_id}
            options={categories}
            onChange={(value) => {
              if (value === form.category_id) return
              setField('category_id', value)
              setField('subcategory_id', null)
            }}
          />
          <SelectField
            icon="layers"
            label="Subcategoría"
            required
            value={form.subcategory_id}
            options={form.category_id && subcategories.categoryId === form.category_id ? subcategories.items : []}
            onChange={(value) => setField('subcategory_id', value)}
            errors={errorOf('product.subcategory_id')}
          />
        </PageCard>

        <PageCard title="Ficha técnica nueva">
          <Text style={styles.note}>Se copia de la ficha del producto; cambia lo que sea distinto para esta referencia.</Text>
          <InputField
            icon="hash"
            label="Código de la ficha"
            required
            upper
            maxLength={11}
            value={form.sheetCode ?? ''}
            onChangeText={(value) => setField('sheetCode', value)}
            errors={errorOf(field('code'))}
          />
          <DateField
            label="Fecha de aprobación"
            required
            value={form.date}
            onChange={(value) => setField('date', value)}
            errors={errorOf(field('date'))}
          />
          <SelectField
            icon="activity"
            label="Estado"
            required
            value={form.status}
            options={statusOptions}
            onChange={(value) => setField('status', value)}
            tone={statusTone}
            errors={errorOf(field('status'))}
          />
          {[
            ['collection_id', 'Colección', 'folder'],
            ['subgroup_id', 'Subgrupo', 'layers'],
            ['garment_type_id', 'Tipo de prenda', 'scissors'],
            ['wash_tone_id', 'Tono de lavado', 'droplet'],
            ['color_id', 'Color', 'circle'],
            ['waistband_type_id', 'Tipo de pretina', 'minus'],
            ['boot_type_id', 'Tipo de bota', 'box'],
            ['yoke_type_id', 'Tipo de cotilla', 'box'],
            ['back_type_id', 'Tipo de trasero', 'box'],
            ['pattern_maker_id', 'Patronista', 'user'],
          ].map(([name, label, icon]) => (
            <SelectField
              key={name}
              icon={icon}
              label={label}
              required
              value={form[name]}
              options={options[name] ?? []}
              onChange={(value) => setField(name, value)}
              errors={errorOf(field(name))}
            />
          ))}
          <InputField
            icon="ruler"
            label="Medida de la pretina"
            required
            keyboardType="decimal-pad"
            value={numericValue(form.measure_of_waistband)}
            onChangeText={(value) => setField('measure_of_waistband', cleanDecimal(value))}
            errors={errorOf(field('measure_of_waistband'))}
          />
          <InputField
            icon="hash"
            label="Número de botones"
            required
            keyboardType="number-pad"
            value={numericValue(form.number_of_buttons)}
            onChangeText={(value) => setField('number_of_buttons', cleanInteger(value))}
            errors={errorOf(field('number_of_buttons'))}
          />
          <SwitchField
            icon="check-square"
            label="¿Muestra física?"
            value={!!form.physical_sample}
            onValueChange={(value) => setField('physical_sample', value)}
            errors={errorOf(field('physical_sample'))}
          />
          <InputField
            icon="message-square"
            label="Observación"
            upper
            multiline
            value={form.observation ?? ''}
            onChangeText={(value) => setField('observation', value)}
            errors={errorOf(field('observation'))}
          />
          <InputField
            icon="file-text"
            label="Descripción"
            multiline
            value={form.description ?? ''}
            onChangeText={(value) => setField('description', value)}
            errors={errorOf(field('description'))}
          />
        </PageCard>

        <PageCard title="Fotos">
          <ImagePickerField
            label="Foto Delantera"
            required
            errors={errorOf(field('photo_d.file'))}
            uri={photos.previewD ?? photos.D?.path ?? null}
            onChange={(asset) => pickPhoto('D', asset)}
          />
          <PhotoActions uri={photos.previewD ?? photos.D?.path ?? null} canRevert={!!photos.previewD} onRevert={() => revertPhoto('D')} />
          <ImagePickerField
            label="Foto Trasera"
            required
            errors={errorOf(field('photo_t.file'))}
            uri={photos.previewT ?? photos.T?.path ?? null}
            onChange={(asset) => pickPhoto('T', asset)}
          />
          <PhotoActions uri={photos.previewT ?? photos.T?.path ?? null} canRevert={!!photos.previewT} onRevert={() => revertPhoto('T')} />
        </PageCard>

        <PageCard title="Tipos de Insumos">
          <Text style={styles.note}>Elija el insumo de cada tipo que requiere la ficha técnica.</Text>
          {supplyTypes.map((type) => {
            const chosen = supplies[type.id]
            const messages = fieldMessages(errors, `supply.${type.id}`)
            return (
              <Pressable key={type.id} onPress={() => setPicker({ typeId: type.id })} style={styles.supply}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.supplyTitle}>{type.name}</Text>
                  <Text style={styles.supplyValue}>{type.description || ''}</Text>
                  <Text style={[styles.supplyValue, { color: theme.textEmphasis }]}>
                    {chosen ? `${chosen.name} - ${chosen.description}` : 'Seleccione...'}
                  </Text>
                  {messages.length ? <Text style={styles.message}>{messages.join(' ')}</Text> : null}
                </View>
                <Feather name="chevron-right" size={18} color={theme.gray500} />
              </Pressable>
            )
          })}
        </PageCard>

        <PageCard title="Especificación de curva">
          <TransformationCurveSection
            destinationErrors={destinationErrors}
            generalErrors={curveErrors}
            destinationSizes={destinationSizes}
            quantitiesLocked={hasReassignment}
            action={
              form.code && hasReassignableOrders ? (
                <Button
                  size="sm"
                  icon={hasReassignment ? 'edit-2' : 'repeat'}
                  title={hasReassignment ? 'Editar Reasignación' : 'Reasignar Lote'}
                  onPress={() => setReassigning(true)}
                />
              ) : null
            }
            curves={curves}
            onQuantity={setQuantity}
            included={includedNow}
            canInclude={(code) => canInclude[code]}
            onToggleInclude={toggleInclude}
            renderDestinationExtra={(code) =>
              code === 'STARA' ? (
                <View style={styles.staraBox}>
                  <InputField
                    icon="tag"
                    label="Código del producto Stara"
                    upper
                    value={stara.code}
                    onChangeText={(value) => setStara({ code: value })}
                    errors={errorOf('product_stara.code')}
                  />
                  <Text style={styles.note}>
                    {staraTrademark
                      ? `Marca ${staraTrademark.name}${staraTrademark.group?.[0]?.name ? ` · Grupo ${staraTrademark.group[0].name}` : ''}`
                      : 'La marca Stara se detecta con el código.'}
                  </Text>
                  {errorOf('product_stara.trademark_id').length ? (
                    <Text style={styles.message}>{errorOf('product_stara.trademark_id').join(' ')}</Text>
                  ) : null}
                  <Text style={styles.note}>
                    Categoría: {categoryLabel || '-'} · Subcategoría: {subcategoryLabel || '-'} (las mismas de la referencia nueva)
                  </Text>
                  {errorOf('product_stara.subcategory_id').length ? (
                    <Text style={styles.message}>{errorOf('product_stara.subcategory_id').join(' ')}</Text>
                  ) : null}
                </View>
              ) : null
            }
          />
          <Text style={styles.note}>
            {DESTINATIONS.map((code) => `${DESTINATION_LABELS[code]}: ${Object.values(curves[code] ?? {}).reduce((a, b) => a + Number(b || 0), 0)} u.`).join('  ·  ')}
          </Text>
        </PageCard>

        <Text style={styles.section}>Procesos</Text>
        <DetailTree
          processes={data.processes}
          onlyProcessId={null}
          ctx={{
            draft: tables,
            patch: (fn) => setTables((prev) => fn(prev)),
            errors,
            models: data.models,
            catalogsData: data.catalogsData,
            typologies: data.typologies,
            detailStatuses: data.detailStatuses,
            canEdit: true,
            showStructure: false,
            ensureDependent: data.ensureDependent,
          }}
        />

        {Object.keys(errors ?? {}).length > 0 ? (
          <Text style={styles.message}>Hay campos con errores. Revisa los marcados en rojo.</Text>
        ) : null}
        {otherErrors.map((message, index) => (
          <Text key={index} style={styles.message}>
            {message}
          </Text>
        ))}
      </FormScroll>

      <FormFooter style={styles.footer}>
        <Button variant="save" title="Guardar" icon="save" loading={saving} disabled={saving} onPress={save} />
      </FormFooter>

      {reassigning ? (
        <ProductionOrderReassignSheet
          products={products ?? []}
          loadingProducts={loadingProducts}
          product={targetProduct}
          sizes={destinationSizes}
          mainOptions={mainOptions}
          staraOptions={staraOptions}
          excludeId={null}
          originId={origin.id}
          // Como la web: la primera vez la hoja abre con el lote de origen ya elegido y sus tres destinos marcados
          saved={reassignment?.origins ?? [{ production_order_id: origin.id, reassigned_details: [], selected_rows: [...DESTINATIONS] }]}
          onAddProduct={() => {
            setReassigning(false)
            toast.warning('Escribe el código del producto Stara en la tarjeta STARA y vuelve a abrir la reasignación.')
          }}
          onSave={saveReassignment}
          onClose={() => setReassigning(false)}
        />
      ) : null}

      {supplyPicker ? (
        <PickerSheet
          visible
          onClose={() => setPicker(null)}
          title={`Insumo: ${supplyPicker.name}`}
          subtitle={supplyPicker.description}
          options={(supplyPicker.supplies ?? []).map((supply) => ({ id: supply.id, name: `${supply.name} - ${supply.description}`, data: supply }))}
          empty="No hay insumos de este tipo"
          onSelect={(option) => {
            setSupplies((prev) => ({ ...prev, [supplyPicker.id]: option.data }))
            setPicker(null)
          }}
        />
      ) : null}
    </FormScreen>
  )
}

export default TransformationCreateScreen
