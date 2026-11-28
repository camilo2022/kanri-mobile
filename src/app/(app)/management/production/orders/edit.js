import { useEffect, useMemo, useState } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native'
import Spinner from '../../../../../components/Spinner'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { usePreventRemove, useRouter } from 'expo-router'
import { useAuth } from '../../../../../context/AuthContext'
import { useConfirm } from '../../../../../context/ConfirmContext'
import { useToast } from '../../../../../context/ToastContext'
import { usePageAction } from '../../../../../context/ChromeContext'
import { useStyles } from '../../../../../theme/ThemeContext'
import { font } from '../../../../../theme/fonts'
import Button from '../../../../../components/Button'
import ProductionManagementService from '../../../../../services/productionManagement.service'
import SupplierTypesService from '../../../../../services/supplier_types.service'
import SuppliersService from '../../../../../services/suppliers.service'
import { supplyTypesService, suppliesService } from '../../../../../services/supplyTypes.service'
import { processesService } from '../../../../../services/processes.service'
import BuildersService from '../../../../../services/builders.service'
import OrderEditor from '../../../../../modules/productionManagement/OrderEditor'
import StaraProductSheet from '../../../../../modules/productionManagement/StaraProductSheet'
import {
  ORDER_ATTRIBUTES,
  PLACE,
  colorLabel,
  fabricLabel,
  findOrderIn,
  supplierLabel,
  toggleCheck,
} from '../../../../../modules/productionManagement/productionModel'
import {
  applyBuilder,
  builderFor,
  colorOptionsOf,
  formErrorsOf,
  formOf,
  fullPayloadOf,
  processRowsOf,
} from '../../../../../modules/productionManagement/orderFormModel'
import { useRouteParams } from '../../../../../navigation/params'
import { NAV_SPACE } from '../../../../../theme/layout'

/**
 * Gestión de Producción, editor de una orden (/management/production/orders/edit). Con `orderId` edita una orden
 * guardada; con `sheetId` (y sin `orderId`) crea una nueva en esa ficha ("Agregar Orden" de la web, con el siguiente
 * lote libre). Edita todo lo que la web deja editar en la fila: estado, lugar y proveedor satélite, prioridad (por
 * criterios o directa), tela, color, curva por destino (con constructor y "Agregar producto" STARA) y las fechas de
 * programación de los procesos. Guarda con POST /management/production/save. Si se intenta salir con cambios sin
 * guardar se pide confirmación (para una orden nueva, salir equivale al "Eliminar" de la web).
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingTop: 16, paddingBottom: 130 + NAV_SPACE },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: t.surface, borderTopWidth: 1, borderTopColor: t.border, paddingHorizontal: 12, paddingTop: 12 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 48, gap: 12 },
  centerText: { fontFamily: font.montserratBold, fontSize: 12, letterSpacing: 1.5, color: t.gray500 },
})

const errorMessage = (failure, fallback) => failure?.error?.message ?? failure?.message ?? fallback

/** Proveedores satélite: los del tipo de la sección "production" (la web toma ese tipo del catálogo). */
const loadSupplierOptions = async () => {
  const types = await SupplierTypesService.all({ in_production_order: 'true' })
  const type = (types.data?.supplier_types ?? []).find((item) => item.settings?.paragraph === 'production')
  if (!type) return []
  const response = await SuppliersService.all(undefined, type.id)
  return (response.data?.suppliers ?? []).map((supplier) => ({ label: supplierLabel(supplier), value: supplier.id }))
}

/** Telas: insumos del tipo de la sección "fabric" (como fetchFabrics de la web), con sus colores en `data`. */
const loadFabricOptions = async () => {
  const types = await supplyTypesService.all({ in_production_order: 'true', without_supplies: true })
  const type = (types.data?.supply_types ?? []).find((item) => item.settings?.paragraph === 'fabric')
  if (!type) return []
  const response = await suppliesService.all(undefined, type.id)
  return (response.data?.supplies ?? []).map((supply) => ({
    label: [supply.name, supply.description].filter(Boolean).join(' - '),
    value: supply.id,
    data: supply,
  }))
}

const OrderScreen = () => {
  const { id, orderId, sheetId } = useRouteParams(['id'])
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const insets = useSafeAreaInsets()
  const styles = useStyles(makeStyles)
  const { can } = useAuth()
  const readOnly = !can('management.production.save')
  const isNew = !orderId

  // Respuesta de find y catálogos de la orden
  const [data, setData] = useState(null)
  const [catalogs, setCatalogs] = useState({ suppliers: [], fabrics: [], processes: [], builders: [] })
  const [loading, setLoading] = useState(true)
  // Solo se guardan aquí los cambios hechos en pantalla (null = nada tocado)
  const [draft, setDraft] = useState(null)
  const [staraProduct, setStaraProduct] = useState(null)
  const [staraOpen, setStaraOpen] = useState(false)
  const [error, setError] = useState(null)
  const [saving, setSaving] = useState(false)
  const [leaving, setLeaving] = useState(false)

  const found = useMemo(() => {
    if (!data?.collection) return null
    if (!isNew) return findOrderIn(data.collection, orderId)
    const sheet = (data.collection.technical_sheets ?? []).find((item) => String(item.id) === String(sheetId))
    return sheet ? { sheet, order: null } : null
  }, [data, orderId, sheetId, isNew])
  const order = found?.order ?? null
  const sheet = found?.sheet ?? null
  const sizes = useMemo(() => sheet?.product?.trademark?.sizes ?? [], [sheet])
  const checks = useMemo(() => data?.checks ?? {}, [data])
  const rules = useMemo(() => data?.rules ?? [], [data])
  const levels = useMemo(() => data?.levels ?? [], [data])
  const statusOptions = useMemo(
    () => (data?.status_production_order ?? []).map((status) => ({ label: status, value: status })),
    [data],
  )

  // Estado de partida: lo guardado en el servidor (o una orden nueva)
  const original = useMemo(
    () => (sheet ? formOf({ order, sheet, checksCatalog: checks, processes: catalogs.processes, sizes }) : null),
    [order, sheet, checks, catalogs.processes, sizes],
  )
  const form = draft ?? original
  const dirty = draft !== null && (isNew || JSON.stringify(draft) !== JSON.stringify(original))

  // La tela guardada se agrega a la lista si no viene en el catálogo, para no perderla
  const fabricOptions = useMemo(() => {
    const list = catalogs.fabrics
    const saved = order?.fabric
    if (saved?.model_id && !list.some((item) => item.value === saved.model_id)) {
      return [...list, { label: fabricLabel(saved) ?? 'Tela guardada', value: saved.model_id, data: saved.model }]
    }
    return list
  }, [catalogs.fabrics, order])
  const colorOptions = useMemo(() => {
    const list = colorOptionsOf(fabricOptions.find((item) => item.value === form?.fabric_id)?.data)
    const saved = order?.color?.[0]
    if (saved && form?.color_id === saved.id && !list.some((item) => item.value === saved.id)) {
      return [...list, { label: colorLabel(saved), value: saved.id }]
    }
    return list
  }, [fabricOptions, form?.fabric_id, form?.color_id, order])
  const builder = useMemo(() => builderFor(catalogs.builders, sheet), [catalogs.builders, sheet])
  const processRows = useMemo(
    () =>
      form
        ? processRowsOf({ order, sheet, processes: catalogs.processes, place: form.production_place, programation: form.programation, unworkedDates: data?.unworked_dates ?? [], workedProcesses: data?.worked_processes ?? [] })
        : [],
    [form, order, sheet, catalogs.processes, data],
  )

  usePageAction(readOnly ? 'Consultar orden' : isNew ? 'Agregar orden' : 'Editar orden')

  useEffect(() => {
    let active = true
    // Si falla un catálogo la orden igual se puede abrir; solo se avisa
    const soft = (promise, message) =>
      promise.catch((failure) => {
        toast.error(errorMessage(failure, message))
        return []
      })
    Promise.all([
      ProductionManagementService.find(id),
      soft(loadSupplierOptions(), 'No se pudieron cargar los proveedores'),
      soft(loadFabricOptions(), 'No se pudieron cargar las telas'),
      soft(processesService.all({ in_production_order: true }).then((body) => body.data?.processes ?? []), 'No se pudieron cargar los procesos'),
      // Sin permiso de constructores la curva se llena a mano (la web también funciona sin constructor)
      BuildersService.all()
        .then((body) => body.data?.builders ?? [])
        .catch(() => []),
    ])
      .then(([response, suppliers, fabrics, processes, builders]) => {
        if (!active) return
        setData(response.data)
        setCatalogs({ suppliers, fabrics, processes, builders })
      })
      .catch((failure) => {
        if (active) toast.error(errorMessage(failure, 'No se pudo cargar la orden'))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [id, toast])

  // La orden (o la ficha) ya no está en la colección: se avisa y se vuelve
  useEffect(() => {
    if (loading || !data || found) return
    toast.error(isNew ? 'La ficha técnica no está en esta colección' : 'La orden de producción no está en esta colección')
    router.back()
  }, [loading, data, found, toast, router, isNew])

  // Aviso al salir con cambios sin guardar (flecha del encabezado, gesto o botón atrás de Android)
  const disablePrevention = usePreventRemove(dirty && !leaving && !readOnly, async ({ repeat }) => {
    const ok = await confirm({
      icon: 'warning',
      title: isNew ? 'Descartar orden de producción' : 'Cambios sin guardar',
      message: isNew
        ? 'La orden de producción nueva no se ha guardado. La información ingresada será eliminada.'
        : 'Los cambios de esta orden de producción aún no se han guardado y se perderán.',
      question: '¿Deseas salir sin guardar?',
      confirmText: 'Sí, salir',
      cancelText: 'Seguir editando',
      danger: true,
    })
    if (!ok) return
    setLeaving(true)
    repeat()
  })

  const update = (change) => setDraft((prev) => change(prev ?? original))
  const onField = (field, value) => update((prev) => ({ ...prev, [field]: value }))
  // Como la web: si pasa a BLESS se quita el proveedor (el satélite solo aplica a SATELITE)
  const onPlace = (value) => update((prev) => ({ ...prev, production_place: value, supplier_id: value === PLACE.BLESS ? null : prev.supplier_id }))
  const onToggle = (key) => update((prev) => toggleCheck(prev, key, rules))
  const onPickLevel = (level) => update((prev) => ({ ...prev, priority: level }))
  const onFabric = (value) =>
    update((prev) => {
      const colors = colorOptionsOf(fabricOptions.find((item) => item.value === value)?.data)
      return { ...prev, fabric_id: value, color_id: colors.some((item) => item.value === prev.color_id) ? prev.color_id : null }
    })
  const mapRow = (destination, change) => (prev) => ({
    ...prev,
    curveTouched: true,
    curve: prev.curve.map((row) => (row.destination === destination ? change(row) : row)),
  })
  const onChangeReference = (destination, value, label) =>
    update(mapRow(destination, (row) => ({ ...row, reference_id: value, reference_code: label })))
  const onChangeQuantity = (destination, sizeId, quantity) =>
    update(mapRow(destination, (row) => ({ ...row, quantities: row.quantities.map((item) => (item.size_id === sizeId ? { ...item, quantity } : item)) })))
  const onApplyBuilder = (destination, total) => update(mapRow(destination, (row) => applyBuilder(builder, row, total)))
  const onChangeDate = (processId, date) =>
    update((prev) => ({
      ...prev,
      programationTouched: true,
      programation: { ...prev.programation, [processId]: { ...prev.programation[processId], date: date || null } },
    }))

  const onStaraCreated = (product) => {
    setStaraProduct(product)
    setStaraOpen(false)
    // Como la web: el producto nuevo queda elegido en el destino STARA
    if (product?.id) onChangeReference('STARA', product.id, product.code)
  }

  const save = async () => {
    // Primero las validaciones que se pueden revisar aquí, sin ir al servidor
    const localErrors = formErrorsOf(order, sheet, form)
    if (Object.keys(localErrors).length > 0) {
      setError({ message: 'Error de validación.', errors: localErrors, attributes: ORDER_ATTRIBUTES })
      toast.error('Revisa los campos marcados.')
      return
    }

    const ok = await confirm({
      icon: 'question',
      title: isNew ? 'Crear orden de producción' : 'Guardar orden de producción',
      message: isNew ? `Se creará la orden del lote ${form.cut} de la referencia ${sheet.product?.code ?? ''}.` : `Se guardarán los cambios del lote ${order.cut ?? ''}.`,
      question: '¿Deseas continuar?',
      confirmText: 'Sí, guardar',
      cancelText: 'Cancelar',
    })
    if (!ok) {
      toast.error('Acción cancelada')
      return
    }

    setSaving(true)
    const result = await ProductionManagementService.save(fullPayloadOf(order, sheet, form))
    setSaving(false)

    if (result.success) {
      setError(null)
      toast.success(isNew ? 'Orden de producción creada' : 'Orden de producción guardada')
      // Ya no hay nada sin guardar: se quita el aviso antes de volver (la programación se recarga al volver)
      setLeaving(true)
      disablePrevention()
      router.back()
      return
    }

    setError(result.error ?? {})
    if (result.error?.errors) {
      toast.error(result.error.message ?? 'Error de validación. Revisa los campos marcados.')
    } else {
      toast.error(errorMessage(result.error, 'No se pudo guardar la orden'))
    }
  }

  if (loading || !form || !sheet) {
    return (
      <View style={styles.center}>
        <Spinner screen>
          <Text style={styles.centerText}>CARGANDO DATOS...</Text>
        </Spinner>
      </View>
    )
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={[styles.scroll, readOnly && { paddingBottom: 40 + NAV_SPACE }]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <OrderEditor
          sheet={sheet}
          isNew={isNew}
          form={form}
          levels={levels}
          checks={checks}
          statusOptions={statusOptions}
          supplierOptions={catalogs.suppliers}
          fabricOptions={fabricOptions}
          colorOptions={colorOptions}
          processRows={processRows}
          builder={builder}
          staraProduct={staraProduct}
          error={error}
          readOnly={readOnly}
          onField={onField}
          onPlace={onPlace}
          onToggle={onToggle}
          onPickLevel={onPickLevel}
          onFabric={onFabric}
          onChangeReference={onChangeReference}
          onChangeQuantity={onChangeQuantity}
          onApplyBuilder={onApplyBuilder}
          onAddStara={() => setStaraOpen(true)}
          onChangeDate={onChangeDate}
        />
      </ScrollView>
      {readOnly ? null : (
        <View style={[styles.footer, { paddingBottom: insets.bottom + NAV_SPACE + 12 }]}>
          <Button variant="success" icon="save" title={isNew ? 'Crear orden' : 'Guardar orden'} loading={saving} onPress={save} />
        </View>
      )}
      <StaraProductSheet visible={staraOpen} sheet={sheet} onClose={() => setStaraOpen(false)} onCreated={onStaraCreated} />
    </KeyboardAvoidingView>
  )
}

export default OrderScreen
