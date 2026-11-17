import { useEffect, useMemo, useState } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native'
import Spinner from '../../../../components/Spinner'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { usePreventRemove, useRouter } from 'expo-router'
import Feather from '@expo/vector-icons/Feather'
import { useAuth } from '../../../../context/AuthContext'
import { useConfirm } from '../../../../context/ConfirmContext'
import { useToast } from '../../../../context/ToastContext'
import { usePageAction } from '../../../../context/ChromeContext'
import { useStyles, useTheme } from '../../../../theme/ThemeContext'
import { font } from '../../../../theme/fonts'
import { cardShadow, radius, NAV_SPACE } from '../../../../theme/layout'
import Button from '../../../../components/Button'
import MultiSelectField from '../../../../components/MultiSelectField'
import { FieldLabel, SelectField } from '../../../../components/forms'
import ProductionManagementService from '../../../../services/productionManagement.service'
import ProductsService from '../../../../services/products.service'
import StaraProductSheet from '../../../../modules/productionManagement/StaraProductSheet'
import ReassignOriginCard from '../../../../modules/productionManagement/ReassignOriginCard'
import {
  DESTINATIONS,
  ORDER_ATTRIBUTES,
  curveOf,
  draftOf,
  findOrderIn,
  orderPayload,
} from '../../../../modules/productionManagement/productionModel'
import {
  allRows,
  availableOf,
  clearLocation,
  emptyGrid,
  emptyProducts,
  originOptionsOf,
  productOptionsOf,
  receiverCurveOf,
  reassignDetailsOf,
  reassignedOriginsOf,
  setQuantity,
  unitsOf,
} from '../../../../modules/productionManagement/reassignModel'
import { useRouteParams } from '../../../../navigation/params'

/**
 * Gestión de Producción, reasignación de curvas (/management/production/reassign): la orden destino (`orderId`)
 * recibe unidades por talla de una o más órdenes de origen. Por cada origen: qué destinos cuentan, su curva
 * disponible y el reparto a la orden destino, con el saldo a la vista y sin pasar del saldo. Luego se guarda con
 * POST /management/production/save (reasigned_curve true); el backend descuenta de los orígenes.
 * Los cambios viven aquí hasta guardar; si se intenta salir con cambios sin guardar se pide confirmación.
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingTop: 16, paddingBottom: 130 + NAV_SPACE },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: t.surface, borderTopWidth: 1, borderTopColor: t.border, paddingHorizontal: 12, paddingTop: 12 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 48, gap: 12, paddingHorizontal: 20 },
  centerText: { fontFamily: font.montserratBold, fontSize: 12, letterSpacing: 1.5, color: t.gray500, textAlign: 'center' },
  card: { backgroundColor: t.surface, borderRadius: radius.card, padding: 16, marginBottom: 14, ...cardShadow },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  cardTitle: { flex: 1, fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
  heroTitle: { fontFamily: font.montserratBold, fontSize: 18, color: t.textEmphasis },
  heroText: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: 2 },
  line: { fontFamily: font.inter, fontSize: 13, color: t.gray700, marginTop: 6 },
  hint: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: 8 },
  errorBox: { backgroundColor: t.dangerSoft, borderRadius: 12, padding: 12, marginBottom: 14, gap: 6 },
  errorTitle: { fontFamily: font.montserratBold, fontSize: 13, color: t.dangerDark },
  errorLine: { fontFamily: font.inter, fontSize: 12, color: t.dangerDark },
  summaryRow: { gap: 2, marginTop: 8 },
  summaryName: { fontFamily: font.montserratBold, fontSize: 13, color: t.textEmphasis },
  summarySizes: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
})

// Nombres de los campos para los errores del 422. Las claves con índice (reassigned_origins.0.selected_rows) se
// agrupan por su primera parte.
const REASSIGN_ATTRIBUTES = {
  ...ORDER_ATTRIBUTES,
  reassigned_origins: 'Órdenes de origen',
  production_order_details: 'Curva de la orden',
}

/** Errores del 422 en líneas legibles: [{ label, message }]. */
const reassignErrorLines = (error) =>
  Object.entries(error?.errors ?? {}).flatMap(([key, messages]) =>
    (Array.isArray(messages) ? messages : [messages]).map((message) => ({
      label: REASSIGN_ATTRIBUTES[key.split('.')[0]] ?? key,
      message: String(message).trim(),
    })),
  )

const ReassignScreen = () => {
  const { id, orderId } = useRouteParams(['id', 'orderId'])
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const insets = useSafeAreaInsets()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const { can } = useAuth()
  const canSave = can('management.production.save')

  // Respuesta de find (colección y criterios) y productos con sus órdenes (las posibles órdenes de origen)
  const [data, setData] = useState(null)
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  // Órdenes de origen elegidas (en orden de selección), sus destinos marcados y su cuadrícula de reparto
  const [selectedIds, setSelectedIds] = useState([])
  const [rowsByOrigin, setRowsByOrigin] = useState({})
  const [grids, setGrids] = useState({})
  // Producto que recibe cada destino de la orden destino (null = "-")
  const [productsByLocation, setProductsByLocation] = useState(emptyProducts)
  const [dirty, setDirty] = useState(false)
  const [error, setError] = useState(null)
  const [saving, setSaving] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [staraProduct, setStaraProduct] = useState(null)
  const [staraOpen, setStaraOpen] = useState(false)

  usePageAction('Reasignar curva')

  const found = useMemo(() => findOrderIn(data?.collection, orderId), [data, orderId])
  const order = found?.order ?? null
  const sheet = found?.sheet ?? null
  const sizes = useMemo(() => sheet?.product?.trademark?.sizes ?? [], [sheet])
  const checks = useMemo(() => data?.checks ?? {}, [data])
  const baseChoices = useMemo(() => productOptionsOf(sheet), [sheet])
  // Producto STARA creado desde aquí cuando la ficha no tiene uno (el "Agregar producto" de la web)
  const productChoices = useMemo(
    () =>
      staraProduct?.id && baseChoices.STARA.length === 1
        ? { ...baseChoices, STARA: [...baseChoices.STARA, { label: staraProduct.code, value: staraProduct.id }] }
        : baseChoices,
    [baseChoices, staraProduct],
  )
  const options = useMemo(() => (order ? originOptionsOf(products, order.id) : []), [products, order])
  const selected = useMemo(
    () => selectedIds.map((value) => options.find((option) => option.value === value)).filter(Boolean),
    [selectedIds, options],
  )
  const availableById = useMemo(
    () =>
      Object.fromEntries(
        selected.map((option) => [option.value, availableOf(option, rowsByOrigin[option.value] ?? allRows(), sizes)]),
      ),
    [selected, rowsByOrigin, sizes],
  )
  const receiverCurve = useMemo(
    () => (order && selected.length > 0 ? receiverCurveOf({ selected, grids, productsByLocation, sizes, order }) : []),
    [order, selected, grids, productsByLocation, sizes],
  )
  const currentCurve = useMemo(() => (order ? curveOf(order, sizes) : []), [order, sizes])

  useEffect(() => {
    let active = true
    // Si fallan los productos no se puede elegir origen, pero se avisa y la pantalla sigue
    const list = ProductsService.all()
      .then((body) => body.data?.products ?? [])
      .catch((failure) => {
        toast.error(failure?.error?.message ?? failure?.message ?? 'No se pudieron cargar las órdenes de origen')
        return []
      })
    Promise.all([ProductionManagementService.find(id), list])
      .then(([response, productList]) => {
        if (!active) return
        setData(response.data)
        setProducts(productList)
      })
      .catch((failure) => {
        if (active) toast.error(failure?.error?.message ?? failure?.message ?? 'No se pudo cargar la orden')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [id, toast])

  // La orden destino ya no está en la colección: se avisa y se vuelve
  useEffect(() => {
    if (loading || !data || found) return
    toast.error('La orden de producción no está en esta colección')
    router.back()
  }, [loading, data, found, toast, router])

  // Aviso al salir con cambios sin guardar (flecha, gesto o botón atrás de Android)
  const disablePrevention = usePreventRemove(dirty && !leaving && canSave, async ({ repeat }) => {
    const ok = await confirm({
      icon: 'warning',
      title: 'Cambios sin guardar',
      message: 'La reasignación de curva aún no se ha guardado y se perderá.',
      question: '¿Deseas salir sin guardar?',
      confirmText: 'Sí, salir',
      cancelText: 'Seguir editando',
      danger: true,
    })
    if (!ok) return
    setLeaving(true)
    repeat()
  })

  // Al elegir órdenes se conservan las que ya estaban y a las nuevas se les crea su cuadrícula vacía (como la web)
  const chooseOrigins = (values) => {
    setSelectedIds(values)
    setRowsByOrigin(Object.fromEntries(values.map((value) => [value, rowsByOrigin[value] ?? allRows()])))
    setGrids(Object.fromEntries(values.map((value) => [value, grids[value] ?? emptyGrid(sizes)])))
    setDirty(true)
  }

  const toggleRow = (originId, location) => {
    setRowsByOrigin((prev) => ({ ...prev, [originId]: { ...prev[originId], [location]: !prev[originId][location] } }))
    setDirty(true)
  }

  const changeQuantity = (originId, location, sizeId, text) => {
    setGrids((prev) => ({
      ...prev,
      [originId]: setQuantity(prev[originId], availableById[originId] ?? {}, location, sizeId, text),
    }))
    setDirty(true)
  }

  const changeProduct = (location, value) => {
    setProductsByLocation((prev) => ({ ...prev, [location]: value }))
    // Sin referencia, el destino se queda en cero en todas las órdenes de origen (como la web)
    if (value === null) setGrids((prev) => clearLocation(prev, location))
    setDirty(true)
  }

  const onStaraCreated = (product) => {
    setStaraProduct(product)
    setStaraOpen(false)
    // Como la web: el producto nuevo queda elegido en el destino STARA
    if (product?.id) changeProduct('STARA', product.id)
  }

  const save = async () => {
    if (selected.length === 0) return

    // Revisión previa de lo que el backend rechazaría: cada origen necesita al menos un destino disponible marcado
    const withoutRows = selected.filter((option) => !DESTINATIONS.some((location) => rowsByOrigin[option.value]?.[location]))
    if (withoutRows.length > 0) {
      const message = `Marca al menos un destino disponible en: ${withoutRows.map((option) => option.label).join(', ')}.`
      setError({ message, errors: { reassigned_origins: [message] } })
      toast.error(message)
      return
    }

    const ok = await confirm({
      icon: 'question',
      title: 'Reasignar curva',
      message: 'Se guardará la información de la reasignación de la curva a la referencia.',
      question: '¿Deseas continuar?',
      confirmText: 'Sí, guardar',
      cancelText: 'Cancelar',
    })
    if (!ok) {
      toast.error('Acción cancelada')
      return
    }

    const reassigned_origins = reassignedOriginsOf({ selected, rowsByOrigin, grids, productsByLocation, sizes })
    const production_order_details = reassignDetailsOf(order, receiverCurve)
    const payload = orderPayload(order, draftOf(order, checks), { reassigned_origins, production_order_details })

    setSaving(true)
    const result = await ProductionManagementService.save(payload)
    setSaving(false)

    if (result.success) {
      setError(null)
      toast.success('Curva reasignada')
      // Ya no hay nada sin guardar: se quita el aviso antes de volver (la programación se recarga al volver)
      setLeaving(true)
      disablePrevention()
      router.back()
      return
    }

    setError(result.error ?? {})
    if (result.error?.errors) {
      toast.error(result.error.message ?? 'Error de validación. Revisa los datos de la reasignación.')
    } else {
      toast.error(result.error?.error?.message ?? result.error?.message ?? 'No se pudo guardar la reasignación')
    }
  }

  if (loading || !order || !sheet) {
    return (
      <View style={styles.center}>
        <Spinner screen>
          <Text style={styles.centerText}>CARGANDO DATOS...</Text>
        </Spinner>
      </View>
    )
  }

  if (!canSave) {
    return (
      <View style={styles.center}>
        <Feather name="lock" size={32} color={theme.gray500} />
        <Text style={styles.centerText}>NO TIENES PERMISO PARA REASIGNAR CURVAS</Text>
      </View>
    )
  }

  const errorList = reassignErrorLines(error)

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.card}>
          <Text style={styles.heroTitle}>Lote {order.cut ?? '—'}</Text>
          <Text style={styles.heroText}>{sheet.product?.code ?? 'Sin referencia'}</Text>
          <Text style={styles.hint}>Orden que recibe las unidades. Su curva por destino hoy:</Text>
          {currentCurve.map((row) => (
            <Text key={row.destination} style={styles.line}>
              {row.destination} · {row.reference?.code ?? 'Sin referencia'} · {row.total} u.
            </Text>
          ))}
        </View>

        {errorList.length > 0 ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorTitle}>Corrige estos errores para guardar</Text>
            {errorList.map((item, index) => (
              <Text key={index} style={styles.errorLine}>
                • {item.label}: {item.message}
              </Text>
            ))}
          </View>
        ) : null}

        <View style={styles.card}>
          <View style={styles.cardHead}>
            <Feather name="grid" size={16} color={theme.navyText} />
            <Text style={styles.cardTitle}>Referencia por destino</Text>
          </View>
          {DESTINATIONS.map((location) => (
            <SelectField
              key={location}
              icon="tag"
              label={location}
              value={productsByLocation[location]}
              onChange={(value) => changeProduct(location, value)}
              options={productChoices[location]}
            />
          ))}
          {baseChoices.STARA.length === 1 && !staraProduct ? (
            <Button variant="light" size="sm" icon="plus" title="Agregar producto STARA" onPress={() => setStaraOpen(true)} />
          ) : null}
          <Text style={styles.hint}>Un destino sin referencia no recibe unidades.</Text>
        </View>

        <View style={styles.card}>
          <View style={styles.cardHead}>
            <Feather name="layers" size={16} color={theme.navyText} />
            <Text style={styles.cardTitle}>Órdenes de origen</Text>
          </View>
          <FieldLabel icon="layers" label="Órdenes que ceden unidades" />
          <MultiSelectField
            value={selectedIds}
            onChange={chooseOrigins}
            options={options.map((option) => ({ label: option.label, value: option.value }))}
            placeholder={options.length ? 'Selecciona una o varias órdenes' : 'Sin órdenes de origen disponibles'}
          />
          <Text style={styles.hint}>Solo se ofrecen órdenes de otras fichas con curva. La orden destino no aparece.</Text>
        </View>

        {selected.map((option) => (
          <ReassignOriginCard
            key={option.value}
            option={option}
            sizes={sizes}
            rows={rowsByOrigin[option.value] ?? allRows()}
            grid={grids[option.value] ?? emptyGrid(sizes)}
            available={availableById[option.value] ?? {}}
            products={productsByLocation}
            onToggleRow={(location) => toggleRow(option.value, location)}
            onChangeQuantity={(location, sizeId, text) => changeQuantity(option.value, location, sizeId, text)}
          />
        ))}

        {selected.length > 0 ? (
          <View style={styles.card}>
            <View style={styles.cardHead}>
              <Feather name="check-circle" size={16} color={theme.navyText} />
              <Text style={styles.cardTitle}>La orden destino recibirá</Text>
            </View>
            {DESTINATIONS.map((location) => {
              const row = receiverCurve.find((item) => item.destination === location)
              const code = productChoices[location].find((item) => item.value === productsByLocation[location])?.label
              return (
                <View key={location} style={styles.summaryRow}>
                  <Text style={styles.summaryName}>
                    {location} · {row ? code : 'Sin referencia'} · {row ? unitsOf(row) : 0} u.
                  </Text>
                  {row ? (
                    <Text style={styles.summarySizes}>
                      {row.sizes
                        .filter((size) => size.quantity > 0)
                        .map((size) => `${sizes.find((item) => String(item.id) === String(size.size_id))?.name ?? size.size_id} ${size.quantity}`)
                        .join(' · ') || 'Sin cantidades por talla'}
                    </Text>
                  ) : null}
                </View>
              )
            })}
          </View>
        ) : null}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + NAV_SPACE + 12 }]}>
        <Button
          variant="save"
          icon="save"
          title="Guardar reasignación"
          loading={saving}
          disabled={selected.length === 0}
          onPress={save}
        />
      </View>

      <StaraProductSheet visible={staraOpen} sheet={sheet} onClose={() => setStaraOpen(false)} onCreated={onStaraCreated} />
    </KeyboardAvoidingView>
  )
}

export default ReassignScreen
