import { useEffect, useMemo, useState } from 'react'
import { Text, View } from 'react-native'
import Spinner from '../../../components/Spinner'
import { useRouter } from 'expo-router'
import * as DocumentPicker from 'expo-document-picker'
import Feather from '@expo/vector-icons/Feather'
import { useAuth } from '../../../context/AuthContext'
import { useConfirm } from '../../../context/ConfirmContext'
import { useToast } from '../../../context/ToastContext'
import { usePageAction } from '../../../context/ChromeContext'
import { useStyles, useTheme } from '../../../theme/ThemeContext'
import { font } from '../../../theme/fonts'
import Button from '../../../components/Button'
import PageCard from '../../../components/PageCard'
import ProductionOrdersService from '../../../services/productionOrders.service'
import ProductionOrdersWriteService from '../../../services/productionOrdersWrite.service'
import ProductsService from '../../../services/products.service'
import { piecesService } from '../../../services/pieces.service'
import { suppliesService, supplyTypesService } from '../../../services/supplyTypes.service'
import SupplierTypesService from '../../../services/supplier_types.service'
import SuppliersService from '../../../services/suppliers.service'
import ProductionOrderGeneralSection from './ProductionOrderGeneralSection'
import ProductionOrderPiecesSection from './ProductionOrderPiecesSection'
import ProductionOrderRollsSection from './ProductionOrderRollsSection'
import ProductionOrderReassignSheet from './ProductionOrderReassignSheet'
import ProductionOrderStaraProductSheet from './ProductionOrderStaraProductSheet'
import { CurveCards, CurveTotals, GroupingCards, KpiTiles, LengthCards } from './ProductionOrderCurvesSection'
import { curvesFromTotals, reassignedOriginsPayload } from './productionOrderReassignModel'
import { productionOrderChanges, sentPositionsOf } from './productionOrderChanges'
import nameWithDescription from '../../../utils/nameWithDescription'
import { isNoChanges, NO_CHANGES_MESSAGE, noChangesMessage } from '../../../utils/changedFields'
import {
  MODEL_PRODUCT,
  MODEL_SUPPLY,
  allErrorMessages,
  buildPayload,
  curveErrorsOf,
  curveLimits,
  cutFor,
  curvesFromOrder,
  detailPositions,
  emptyCurves,
  emptyRows,
  fabricDetailOf,
  fieldErrorsOf,
  kpisOf,
  largesFromSettings,
  lengthGroupsOf,
  mergePieces,
  pieceByName,
  piecesFromOrder,
  rollsFromOrder,
  rowErrorsOf,
  rowsFromQuantities,
} from './productionOrderFormModel'
import { NAV_SPACE } from '../../../theme/layout'
import FormScreen, { FormFooter, FormScroll } from '../../../components/FormScreen'

/**
 * Crear o editar una orden de producción de un producto (la web: productionOrder/Create.js y Edit.js). La orden cuelga
 * de la ficha técnica del producto. Al crear, la letra del lote (A, B, …) la da el backend (meta.next_cut). Al
 * editar (con `orderId`), el formulario se llena con la orden guardada y el lote no cambia.
 *
 * Secciones, en el orden de la web: datos generales, piezas, rollos, curvas por destino, agrupaciones de tela y largos.
 *
 * @param {string|number} productId - Producto de la ruta (llega por memoria)
 * @param {string|number} [orderId] - Orden a editar; sin él, la pantalla crea una orden nueva
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 150 + NAV_SPACE },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 48, gap: 12, paddingHorizontal: 24 },
  centerText: { fontFamily: font.montserratBold, fontSize: 11, letterSpacing: 1.5, color: t.gray500 },
  emptyText: { fontFamily: font.inter, fontSize: 13, color: t.textMuted, textAlign: 'center' },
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
  banner: { backgroundColor: t.dangerSoft, borderRadius: 14, padding: 12, marginBottom: 12, gap: 6 },
  bannerTitle: { fontFamily: font.montserratBold, fontSize: 13, color: t.danger },
  bannerText: { fontFamily: font.inter, fontSize: 12, color: t.danger },
  sub: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginBottom: 12 },
  label: { fontFamily: font.interBold, fontSize: 11, letterSpacing: 0.6, color: t.gray500, marginBottom: 8, marginTop: 4 },
})

// Campos que el formulario muestra junto a su control; el resto de errores van en el aviso de arriba
const FIELD_KEYS = [
  'efficiency',
  'cut',
  'fabric_id',
  'color_id',
  'width',
  'pocket_fabric',
  'observation',
  'status',
  'production_place',
  'supplier_id',
  'strokes',
  'strokes_file',
  'strokes_file.file',
]
// Errores de las agrupaciones de curva (groupingErrors de la web): el insumo, la tela y las filas (…N.rows…)
const isGroupingKey = (key) =>
  key.includes(MODEL_SUPPLY) || key.startsWith('production_order_details.fabric') || /^production_order_details\.\d+\.rows/.test(key)
const isShownKey = (key) =>
  FIELD_KEYS.includes(key) || key.startsWith('settings.') || key.includes(MODEL_PRODUCT) || isGroupingKey(key)

// Límite del backend para el PDF de trazos: 10 MB (strokes_file.file, max:10240 en KB)

// Opciones de una lista con las referencias que ya tiene la orden, aunque no estén en la lista de la ficha
const withCurrent = (base, ids, product) => [
  ...base,
  ...[...new Set(ids)]
    .filter((id) => id !== null && id !== undefined && !base.some((option) => option.value === id))
    .map((id) => ({ label: product && product.id === id ? product.code : String(id), value: id })),
]

const ProductionOrderForm = ({ productId, orderId = null }) => {
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const { can } = useAuth()
  const editing = orderId !== null && orderId !== undefined && orderId !== ''
  const allowed = can(editing ? 'technical_sheets.production_orders.update' : 'technical_sheets.production_orders.store')

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState({})
  // Catálogos y ficha: se cargan una vez al entrar
  const [catalog, setCatalog] = useState({
    sheet: null,
    product: null,
    productStara: null,
    sizes: [],
    statuses: [],
    fabrics: [],
    suppliers: [],
    pieceOptions: [],
    rolloType: null,
  })
  // Orden guardada (solo al editar)
  const [order, setOrder] = useState(null)
  const [cut, setCut] = useState('')
  const [general, setGeneral] = useState({
    production_place: 'BLESS',
    supplier_id: '',
    efficiency: '',
    width: '',
    status: null,
    pocket_fabric: false,
    observation: '',
    fabric_id: null,
    color_id: null,
    trazos: null,
  })
  const [curves, setCurves] = useState([])
  const [rows, setRows] = useState([])
  // Largo por cantidad: se guarda por cantidad y no por fila, así sobrevive a cambios en las agrupaciones
  const [larges, setLarges] = useState({})
  const [pieces, setPieces] = useState([])
  const [rolls, setRolls] = useState([])
  // Reasignar Lote: orígenes ya aceptados (null = sin reasignación), hoja abierta y productos para elegir orígenes
  const [reassignment, setReassignment] = useState(null)
  const [reassigning, setReassigning] = useState(false)
  const [reassignProducts, setReassignProducts] = useState(null)
  const [loadingReassign, setLoadingReassign] = useState(false)
  // "Agregar producto" Stara
  const [addingProduct, setAddingProduct] = useState(false)

  usePageAction(editing ? 'Editar Orden de Producción' : 'Crear Orden de Producción')

  useEffect(() => {
    // Sin permiso no se carga nada: la pantalla muestra el aviso antes que el estado de carga
    if (!allowed) return undefined
    let active = true
    const load = async () => {
      try {
        const sheetBody = await ProductionOrdersService.findTechnicalSheet(productId)
        const sheet = sheetBody.data?.technical_sheet
        if (!sheet) throw { error: { message: 'Este producto no tiene ficha técnica.' } }
        const [orderBody, productBody, typesBody, supplierTypesBody, ordersBody, piecesBody] = await Promise.all([
          editing ? ProductionOrdersService.find(orderId) : null,
          ProductsService.find(sheet.product_id),
          supplyTypesService.all({ without_supplies: true }),
          SupplierTypesService.all({ in_production_order: 'true' }),
          // Como la web, el lote cuenta también las órdenes en papelera; las piezas del lote A salen de esta página
          editing
            ? null
            : ProductionOrdersService.all(sheet.id, { with_trashed: true, per_page: 10, page: 1, column: 'id', dir: 'asc' }),
          piecesService.all().catch(() => null),
        ])
        const product = productBody.data?.product
        // Tela: el tipo TELA (218 si no aparece, como la web); proveedores de producción (423 por defecto)
        const telaType = typesBody.data?.supply_types?.find((type) => type.name === 'TELA')
        const rolloType = typesBody.data?.supply_types?.find((type) => type.name === 'ROLLO') ?? null
        const productionType = supplierTypesBody.data?.supplier_types?.find(
          (type) => type.settings?.paragraph === 'production',
        )
        const [suppliesBody, suppliersBody] = await Promise.all([
          suppliesService.all(undefined, telaType?.id ?? 218),
          SuppliersService.all(undefined, productionType?.id ?? 423),
        ])
        if (!active) return

        const sizes = product?.trademark?.sizes ?? []
        setCatalog({
          sheet,
          product,
          productStara: sheet.products ?? null,
          sizes,
          statuses: (sheetBody.data?.status_production_order ?? []).map((status) => ({ label: status, value: status })),
          fabrics: (suppliesBody.data?.supplies ?? []).map((fabric) => ({
            label: nameWithDescription(fabric),
            value: fabric.id,
            colors: fabric.color_id ?? [],
          })),
          suppliers: (suppliersBody.data?.suppliers ?? []).map((supplier) => ({
            label: `${supplier.settings?.code} - ${supplier.name}`,
            value: supplier.id,
          })),
          pieceOptions: (piecesBody?.data?.pieces ?? []).map((piece) => ({ label: piece.name, value: piece.id })),
          rolloType,
        })
        if (!piecesBody) toast.warning('No se pudo cargar el catálogo de piezas')

        if (editing) {
          const found = orderBody?.data?.production_order
          if (!found) throw { error: { message: 'No se encontró la orden de producción.' } }
          // Edit.js de la web: el formulario sale de la orden guardada
          const fabricId = found.fabric?.model?.id ?? null
          const grouped = rowsFromQuantities(fabricDetailOf(found, fabricId)?.production_order_detail_quantities ?? [], sizes)
          setOrder(found)
          setCut(found.cut ?? '')
          setGeneral({
            production_place: found.production_place || 'BLESS',
            supplier_id: found.supplier_id ?? '',
            efficiency: String(found.efficiency ?? ''),
            width: String(found.width ?? ''),
            status: found.status || 'Pendiente',
            pocket_fabric: !!found.pocket_fabric,
            observation: found.observation ?? '',
            fabric_id: fabricId,
            color_id: found.color?.[0]?.id ?? null,
            trazos: null,
          })
          setCurves(curvesFromOrder(found, sizes))
          setRows(grouped.length ? grouped : emptyRows(sizes))
          setLarges(largesFromSettings(found.settings))
          setPieces(piecesFromOrder(found))
          setRolls(rollsFromOrder(found))
        } else {
          // El lote sale de las órdenes que ya hay; las piezas se copian de la orden A, como la web
          const total = ordersBody?.data?.meta?.pagination?.total ?? 0
          const cutA = (ordersBody?.data?.production_orders ?? []).find((item) => item.cut === 'A')
          const nextCut = ordersBody?.data?.meta?.next_cut
          setCut(nextCut === undefined ? cutFor(total) : (nextCut ?? ''))
          if (nextCut === null) toast.warning('No se pueden crear más lotes: esta referencia ya usó el lote Z.')
          setCurves(emptyCurves(sizes))
          setRows(emptyRows(sizes))
          setPieces(piecesFromOrder(cutA))
          // Los trazos del lote A se heredan (la web los carga como archivo actual: strokesCutA)
          if (cutA?.strokes?.id) {
            setGeneral((current) => ({ ...current, trazos: { strokesFileId: cutA.strokes.id, name: cutA.strokes.name } }))
          }
        }
      } catch (error) {
        if (active) toast.error(error?.error?.message ?? error?.message ?? 'No se pudo cargar el formulario')
      } finally {
        if (active) setLoading(false)
      }
    }
    load()
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId, orderId, allowed])

  const { sheet, product, sizes } = catalog
  const fabric = catalog.fabrics.find((item) => item.value === general.fabric_id)
  const colors = (fabric?.colors ?? []).map((color) => ({
    label: `${color.settings?.code ?? ''} - ${color.name}`,
    value: color.id,
  }))
  const limits = useMemo(() => curveLimits(curves, sizes), [curves, sizes])
  const lengths = useMemo(
    () =>
      lengthGroupsOf(
        rows,
        Object.entries(larges).map(([quantity, large]) => ({ quantity: Number(quantity), large })),
      ),
    [rows, larges],
  )
  const kpis = useMemo(() => kpisOf(lengths, general.width, editing), [lengths, general.width, editing])
  // Una orden que ya recibió una reasignación no vuelve a reasignarse (la web oculta el botón: is_reasigned)
  // Tampoco una que ya se empezó a trabajar ni un lote cancelado (salvo para quitar la que se acaba de hacer)
  const canReassign = !(order?.reassignments?.length > 0) && !order?.in_traceability && (general.status !== 'Cancelado' || !!reassignment)
  // Al editar solo viajan los elementos cambiados: posición de cada pieza y rollo en lo último que se envió
  const [sentPositions, setSentPositions] = useState(null)
  // Posición de cada pieza y rollo en production_order_details (para mostrar sus errores en la fila)
  const positions = useMemo(
    () =>
      editing
        ? {
            pieces: pieces.map((item) => sentPositions?.pieces[item.piece] ?? -1),
            rolls: rolls.map((item) => sentPositions?.rolls[item.id] ?? -1),
          }
        : detailPositions({ curves, pieces, rolls }),
    [editing, sentPositions, curves, pieces, rolls],
  )

  // Opciones de referencia: NACIONAL y MEDELLÍN usan el producto de la ficha; STARA usa el producto Stara
  const productOptions = product
    ? [
        { label: '-', value: null },
        { label: product.code, value: product.id },
      ]
    : []
  const staraOptions = catalog.productStara
    ? [
        { label: '-', value: null },
        { label: catalog.productStara.code, value: catalog.productStara.id },
      ]
    : []
  const productOptionsList = withCurrent(
    productOptions,
    curves.filter((curve) => curve.location !== 'STARA').map((curve) => curve.productId),
    product,
  )
  const staraOptionsList = withCurrent(
    staraOptions,
    curves.filter((curve) => curve.location === 'STARA').map((curve) => curve.productId),
    product,
  )

  // Quita el error de un campo cuando el usuario lo corrige
  const clearError = (key) =>
    setErrors((current) => {
      if (!current[key]) return current
      const next = { ...current }
      delete next[key]
      return next
    })

  const setField = (key, value) => {
    setGeneral((current) => ({ ...current, [key]: value }))
    clearError(key)
  }

  // Al cambiar de tela se limpia el color (cada tela tiene sus colores) y los rollos (son de la tela), como la web
  const setFabric = (value) => {
    if (value !== general.fabric_id) setRolls([])
    setGeneral((current) => ({ ...current, fabric_id: value, color_id: null }))
    clearError('fabric_id')
    clearError('color_id')
  }

  const setCurvePick = (location, productId) =>
    setCurves((current) => current.map((curve) => (curve.location === location ? { ...curve, productId } : curve)))

  const setCurveQuantity = (location, sizeId, digits) => {
    const quantity = digits === '' ? 0 : Number(digits)
    setCurves((current) =>
      current.map((curve) =>
        curve.location === location
          ? { ...curve, sizes: { ...curve.sizes, [sizeId]: { ...curve.sizes[sizeId], quantity } } }
          : curve,
      ),
    )
  }

  const setRowQuantity = (index, sizeId, digits) => {
    const quantity = digits === '' ? 0 : Number(digits)
    setRows((current) =>
      current.map((row, rowIndex) =>
        rowIndex === index ? { ...row, sizes: { ...row.sizes, [sizeId]: { ...row.sizes[sizeId], quantity } } } : row,
      ),
    )
  }

  const addRow = () =>
    setRows((current) => [
      ...current,
      { ...emptyRows(sizes)[0], id: Math.max(0, ...current.map((row) => row.id)) + 1 },
    ])

  const removeRow = async (rowId) => {
    const ok = await confirm({
      icon: 'warning',
      title: 'Eliminar Fila',
      message: 'Se eliminará la fila. La información de la fila será eliminada.',
      question: '¿Deseas continuar?',
      confirmText: 'Sí, eliminar',
      cancelText: 'Cancelar',
      danger: true,
    })
    if (ok) setRows((current) => current.filter((row) => row.id !== rowId))
  }

  const setLarge = (quantity, value) => setLarges((current) => ({ ...current, [quantity]: value }))

  // Piezas: agregar, cambiar, quitar y pegar desde Excel
  const setPieceRow = (id, patch) =>
    setPieces((current) => current.map((item) => (item.id === id ? { ...item, ...patch } : item)))

  const addPiece = () =>
    setPieces((current) => [...current, { id: Math.max(0, ...current.map((item) => item.id)) + 1, piece: null, quantity: '1' }])

  const removePiece = async (row) => {
    const ok = await confirm({
      icon: 'warning',
      title: 'Eliminar Fila',
      message: 'Se eliminará la fila. La información de la fila será eliminada.',
      question: '¿Deseas continuar?',
      confirmText: 'Sí, eliminar',
      cancelText: 'Cancelar',
      danger: true,
    })
    if (ok) setPieces((current) => current.filter((item) => item.id !== row.id))
  }

  // Como la web: solo entran las filas cuya pieza existe; el aviso cuenta todas las filas pegadas
  const pastePieces = (preview) => {
    const incoming = preview
      .map((row) => ({ row, option: pieceByName(catalog.pieceOptions, row.piece) }))
      .filter((item) => item.option)
      .map((item) => ({ piece: item.option.value, quantity: item.row.quantity }))
    setPieces((current) => mergePieces(current, incoming))
    toast.success(`Se agregaron ${preview.length} filas correctamente`)
  }

  // Rollos: cantidad utilizada, quitar y agregar desde el listado
  const setRollUtilized = (id, value) =>
    setRolls((current) => current.map((item) => (item.id === id ? { ...item, utilized: value } : item)))

  const removeRoll = async (id) => {
    const ok = await confirm({
      icon: 'warning',
      title: 'Eliminar Fila',
      message: 'Se eliminará la fila. La información de la fila será eliminada.',
      question: '¿Deseas continuar?',
      confirmText: 'Sí, eliminar',
      cancelText: 'Cancelar',
      danger: true,
    })
    if (ok) setRolls((current) => current.filter((item) => item.id !== id))
  }

  const addRolls = (list) =>
    setRolls((current) => [...current, ...list.filter((item) => !current.some((row) => row.id === item.id))])

  // Reasignar Lote: los productos (con sus órdenes) se piden al abrir la primera vez, como loadReferences de la web
  const openReassign = async () => {
    setReassigning(true)
    if (reassignProducts) return
    setLoadingReassign(true)
    try {
      const body = await ProductsService.all()
      setReassignProducts(body.data?.products ?? [])
    } catch (error) {
      toast.error(error?.error?.message ?? error?.message ?? 'No se pudieron cargar las órdenes de origen')
      setReassigning(false)
    } finally {
      setLoadingReassign(false)
    }
  }

  // Al aceptar, la curva de la orden pasa a ser lo reasignado (setData de la web) y los orígenes viajan al guardar
  const saveReassignment = ({ origins, totals }) => {
    setReassignment({ origins })
    setCurves(curvesFromTotals(totals, sizes))
    setReassigning(false)
  }

  // Producto Stara recién creado: queda disponible para el destino STARA
  const productCreated = (created) => {
    if (created) setCatalog((current) => ({ ...current, productStara: created }))
    setAddingProduct(false)
  }

  const pickStrokes = async () => {
    const result = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true })
    if (result.canceled || !result.assets?.length) return
    const asset = result.assets[0]
    setField('trazos', { uri: asset.uri, name: asset.name, type: 'application/pdf' })
  }

  const save = async () => {
    // Al editar solo se manda lo que cambió (lo quitado va en removed_details); si no cambió nada, se avisa y no se llama
    const edit = editing
      ? productionOrderChanges({
          general: { ...general, cut },
          order,
          curves,
          rows,
          lengths,
          pieces,
          rolls,
          reassignedOrigins: reassignment ? reassignedOriginsPayload(reassignment.origins) : null,
        })
      : null
    // Una fila sin pieza no se puede comparar con lo guardado: se pide corregirla antes de enviar. Las cantidades en cero sí
    // se envían y el servidor marca cada fila
    if (editing && pieces.some((item) => !item.piece)) {
      toast.error('Cada fila de pieza necesita su nombre. Para quitarla usa el botón de eliminar.')
      return
    }
    if (edit?.isEmpty) {
      toast.info(NO_CHANGES_MESSAGE)
      return
    }
    const ok = await confirm(
      editing
        ? {
            icon: 'question',
            title: 'Editar Orden de Producción',
            message: 'Se guardará la nueva información de la orden de producción del producto en el sistema.',
            question: '¿Deseas continuar?',
            confirmText: 'Sí, guardar',
            cancelText: 'Cancelar',
          }
        : {
            icon: 'question',
            title: 'Crear Orden de Producción',
            message: 'Se guardará la información de la orden de producción del producto en el sistema.',
            question: '¿Deseas continuar?',
            confirmText: 'Sí, crear',
            cancelText: 'Cancelar',
          },
    )
    if (!ok) {
      toast.info('Acción cancelada')
      return
    }
    setSaving(true)
    setErrors({})
    const payload = editing
      ? edit.payload
      : buildPayload({
          technicalSheetId: sheet.id,
          general: { ...general, cut },
          curves,
          rows,
          lengths,
          pieces,
          rolls,
          reassignment: reassignment ? { origins: reassignedOriginsPayload(reassignment.origins) } : null,
        })
    if (editing) setSentPositions(sentPositionsOf(payload.production_order_details ?? []))
    try {
      const response = editing
        ? await ProductionOrdersWriteService.update(orderId, payload)
        : await ProductionOrdersWriteService.store(payload)
      toast.success(response.message ?? (editing ? 'Orden actualizada' : 'Orden creada'))
      router.back()
    } catch (error) {
      // «Sin cambios» / «sin campos» (llave fields) es un aviso, no un error
      if (isNoChanges(error)) {
        setSaving(false)
        toast.info(noChangesMessage(error))
        return
      }
      if (error?.errors) {
        setErrors(error.errors)
        // Mismo aviso que la web para los 422
        toast.error(
          error.message === 'Error de validación.' || !error.message
            ? 'Error al guardar: revisa los campos y tablas marcados en rojo.'
            : error.message,
        )
      } else {
        toast.error(error?.error?.message ?? error?.message ?? 'No se pudo guardar la orden')
      }
      setSaving(false)
    }
  }

  if (!allowed) {
    return (
      <View style={styles.center}>
        <Text style={styles.emptyText}>
          {editing ? 'No tienes permiso para editar órdenes de producción.' : 'No tienes permiso para crear órdenes de producción.'}
        </Text>
      </View>
    )
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <Spinner screen>
          <Text style={styles.centerText}>CARGANDO DATOS...</Text>
        </Spinner>
      </View>
    )
  }

  if (!sheet || !product || (editing && !order)) {
    return (
      <View style={styles.center}>
        <Feather name="alert-circle" size={40} color={theme.gray400} />
        <Text style={styles.emptyText}>No se pudo cargar el formulario.</Text>
      </View>
    )
  }

  // Errores de cada fila de pieza o rollo: se muestran en la fila, no en el aviso de arriba
  const pieceKeyOf = (item) => `pieces.${item?.piece}`
  const rollKeyOf = (item) => `rolls.${item?.id}`
  const pieceErrorsOf = (index) => rowErrorsOf(errors, positions.pieces[index], pieceKeyOf(pieces[index]))
  const rollErrorsOf = (index) => rowErrorsOf(errors, positions.rolls[index], rollKeyOf(rolls[index]))
  const rowKeys = new Set([
    ...pieces.map(pieceKeyOf),
    ...rolls.map(rollKeyOf),
    ...[...positions.pieces, ...positions.rolls].flatMap((index) => [
      `production_order_details.${index}.settings.quantity`,
      `production_order_details.${index}.model_id`,
    ]),
  ])
  const bannerMessages = Object.entries(errors)
    .filter(([key]) => !isShownKey(key) && !rowKeys.has(key))
    .flatMap(([, messages]) => messages)
  const groupingErrors = Object.entries(errors)
    .filter(([key]) => isGroupingKey(key))
    .flatMap(([, messages]) => messages)

  return (
    <FormScreen>
      <FormScroll contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {allErrorMessages(errors).length > 0 ? (
          <View style={styles.banner}>
            <Text style={styles.bannerTitle}>Revisa los datos marcados en rojo</Text>
            {bannerMessages.map((message, index) => (
              <Text key={index} style={styles.bannerText}>
                {message}
              </Text>
            ))}
          </View>
        ) : null}

        <PageCard title="Datos de la orden">
          <ProductionOrderGeneralSection
            sheet={sheet}
            cut={cut}
            general={general}
            errors={errors}
            statuses={catalog.statuses}
            suppliers={catalog.suppliers}
            fabrics={catalog.fabrics}
            colors={colors}
            onChange={setField}
            onFabricChange={setFabric}
            onPickStrokes={pickStrokes}
            onRemoveStrokes={() => setField('trazos', null)}
            editing={editing}
            existingStrokes={order?.strokes?.name ?? null}
          />
        </PageCard>

        <PageCard title="Piezas de la referencia">
          <ProductionOrderPiecesSection
            pieces={pieces}
            catalog={catalog.pieceOptions}
            canEdit={cut === 'A'}
            errorsOf={pieceErrorsOf}
            onChange={setPieceRow}
            onAdd={addPiece}
            onRemove={removePiece}
            onPasteConfirm={pastePieces}
          />
        </PageCard>

        <PageCard title="Rollos de tela a utilizar">
          <ProductionOrderRollsSection
            rolls={rolls}
            rolloType={catalog.rolloType}
            fabricId={general.fabric_id}
            fabricLabel={fabric?.label ?? ''}
            errorsOf={rollErrorsOf}
            onUtilized={setRollUtilized}
            onRemove={removeRoll}
            onAdd={addRolls}
          />
        </PageCard>

        <PageCard title="Curvas por destino">
          <Text style={styles.sub}>Elige la referencia de cada destino y escribe la cantidad por talla.</Text>
          {canReassign ? (
            <Button
              variant="light"
              icon={reassignment ? 'edit-2' : 'repeat'}
              title={reassignment ? 'Editar Reasignación' : 'Reasignar Lote'}
              onPress={openReassign}
              style={{ marginBottom: 12 }}
            />
          ) : null}
          <CurveCards
            curves={curves}
            sizes={sizes}
            productOptions={productOptionsList}
            staraOptions={staraOptionsList}
            staraMissing={!catalog.productStara}
            errorsOf={(location) => curveErrorsOf(errors, location)}
            onPick={setCurvePick}
            onQuantity={setCurveQuantity}
            onAddProduct={() => setAddingProduct(true)}
          />
          <Text style={styles.label}>TOTALES POR TALLA</Text>
          <CurveTotals curves={curves} sizes={sizes} />
        </PageCard>

        <PageCard title="Agrupaciones de curva">
          <Text style={styles.sub}>Cómo se corta la tela por talla. Las tallas sin curva de producto están bloqueadas.</Text>
          <GroupingCards
            rows={rows}
            sizes={sizes}
            curves={curves}
            limits={limits}
            fabricLabel={fabric?.label ?? ''}
            colorLabel={colors.find((item) => item.value === general.color_id)?.label ?? ''}
            errors={groupingErrors}
            onQuantity={setRowQuantity}
            onAddRow={addRow}
            onRemoveRow={removeRow}
          />
        </PageCard>

        <PageCard title="Largos por agrupación">
          <KpiTiles kpis={kpis} />
          <LengthCards
            lengths={lengths}
            errorsOf={(index) => fieldErrorsOf(errors, `settings.${index}.large`)}
            onLarge={setLarge}
          />
        </PageCard>
      </FormScroll>

      <FormFooter style={styles.footer}>
        <Button variant="save" title="Guardar" icon="save" loading={saving} disabled={saving} onPress={save} />
      </FormFooter>

      {reassigning ? (
        <ProductionOrderReassignSheet
          products={reassignProducts ?? []}
          loadingProducts={loadingReassign}
          product={product}
          sizes={sizes}
          mainOptions={productOptions}
          staraOptions={staraOptions}
          excludeId={editing ? orderId : null}
          saved={reassignment?.origins ?? null}
          suspended={addingProduct}
          onAddProduct={() => setAddingProduct(true)}
          onSave={saveReassignment}
          onClose={() => setReassigning(false)}
        />
      ) : null}

      <ProductionOrderStaraProductSheet
        visible={addingProduct}
        sheet={sheet}
        product={product}
        onClose={() => setAddingProduct(false)}
        onCreated={productCreated}
      />
    </FormScreen>
  )
}

export default ProductionOrderForm
