import { useEffect, useRef, useState } from 'react'
import { Text, TextInput, View } from 'react-native'
import Button from '../../components/Button'
import Dots from '../../components/Dots'
import SearchSelectField from '../../components/SearchSelectField'
import SizeTable from '../../components/SizeTable'
import { FieldHint } from '../../components/crud/RecordForm'
import { useAuth } from '../../context/AuthContext'
import InventoriesService from '../../services/inventories.service'
import { useStyles } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { size as sizes, radius } from '../../theme/layout'
import { errorReason } from '../../utils/errorReason'
import { canAny } from '../../utils/listPermissions'
import { digits } from '../../utils/numberText'
import { PRODUCT_LISTS } from '../inventories/Reference'
import WarehouseField from '../inventories/WarehouseField'
import AlertBox from './AlertBox'
import Sheet from './Sheet'

/**
 * Hoja para agregar una referencia al pedido o cambiar sus cantidades: bodega, referencia y unidades por talla según lo
 * disponible. Al agregar queda abierta para seguir con la siguiente.
 *
 * @param {number} headquarterId - sede del pedido
 * @param {Object} warehouses - de `useWarehouses(headquarterId)`
 * @param {Object} references - de `useReferences()`
 * @param {Object} [detail] - la que se cambia: { product_id, code, warehouse_id, quantities, reserved } (`reserved`: sus
 *   unidades ya están descontadas de lo disponible)
 * @param {number} [warehouseId] - bodega con la que abre al agregar
 * @param {number[]} [taken] - referencias que ya están en el pedido
 * @param {string} [summary] - cuánto lleva el pedido
 * @param {string[]} [initialErrors] - lo que el servidor respondió antes sobre ella
 * @param {Function} onSubmit - async (referencia) => void; si lanza un error de la API, sale en la hoja
 * @param {Function} onClose
 */
const makeStyles = (t) => ({
  center: { alignItems: 'center', paddingVertical: 24 },
  input: { width: '100%', minHeight: sizes.touch, borderRadius: radius.xs, borderWidth: 1.5, borderColor: t.border, backgroundColor: t.surfaceAlt, paddingVertical: 4, textAlign: 'center', fontFamily: font.montserratBold, fontSize: 16, color: t.textEmphasis },
  over: { borderColor: t.danger, color: t.danger },
  text: { fontFamily: font.inter, fontSize: 13, lineHeight: 19, color: t.textMuted, marginTop: 10 },
  error: { fontFamily: font.inter, fontSize: 13, lineHeight: 19, color: t.danger, marginTop: 10 },
  name: { fontFamily: font.montserratBold, fontSize: 17, color: t.textEmphasis, marginBottom: 10 },
  added: { fontFamily: font.interSemi, fontSize: 13, color: t.successDark, marginBottom: 12 },
})

const NONE = []

const DetailSheet = ({ headquarterId, warehouses, references, detail, warehouseId: initialWarehouse, taken = NONE, summary, initialErrors = NONE, onSubmit, onClose }) => {
  const styles = useStyles(makeStyles)
  const { can } = useAuth()
  const canProducts = canAny(can, PRODUCT_LISTS)
  const [chosenWarehouse, setChosenWarehouse] = useState(detail?.warehouse_id ?? initialWarehouse ?? null)
  const [product, setProduct] = useState(detail ? { value: detail.product_id, label: detail.code } : null)
  const [quantities, setQuantities] = useState(detail?.quantities ?? {})
  const [state, setState] = useState({ key: null, data: null, error: null })
  const [attempt, setAttempt] = useState(0)
  const [errors, setErrors] = useState(initialErrors)
  const [saving, setSaving] = useState(false)
  const [added, setAdded] = useState(null)
  const inputs = useRef({})

  const warehouseId = chosenWarehouse ?? (warehouses.options.length === 1 ? warehouses.options[0].value : null)
  const productId = product?.value ?? null
  const repeated = !detail && taken.includes(productId)
  // La respuesta guarda a qué consulta pertenece: si ya se pidió otra, no se muestra
  const key = productId && warehouseId && !repeated ? [warehouseId, productId, attempt].join('-') : null

  useEffect(() => {
    if (!key) return
    let active = true
    InventoriesService.query({ headquarter_id: headquarterId, warehouse_id: warehouseId, product_id: productId })
      .then((response) => active && setState({ key, data: response.data, error: null }))
      .catch((error) => active && setState({ key, data: null, error: errorReason(error, 'No se pudo consultar la referencia') }))
    return () => {
      active = false
    }
  }, [key, headquarterId, warehouseId, productId])

  const current = state.key === key ? state : { data: null, error: null }
  const available = Object.fromEntries((current.data?.sizes ?? []).map((size) => [size.size_id, size.quantity]))
  if (detail?.reserved) Object.entries(detail.reserved).forEach(([id, quantity]) => (available[id] = (available[id] ?? 0) + quantity))
  const all = (current.data?.product?.product?.trademark?.sizes ?? []).map(({ id, name }) => ({ id, name })).sort((a, b) => a.id - b.id)
  // Solo se puede pedir donde hay unidades; las demás tallas de la marca se envían en 0
  const shown = all.filter((size) => available[size.id] > 0 || Number(quantities[size.id]) > 0)
  const empty = all.filter((size) => !shown.includes(size))
  const over = shown.filter((size) => (Number(quantities[size.id]) || 0) > (available[size.id] ?? 0))
  const total = shown.reduce((units, size) => units + (Number(quantities[size.id]) || 0), 0)

  const change = (id, text) => {
    setQuantities((values) => ({ ...values, [id]: digits(text) }))
    setErrors(NONE)
  }

  const reset = (next) => {
    setErrors(NONE)
    setAdded(null)
    setQuantities({})
    next()
  }

  const submit = async () => {
    setSaving(true)
    setErrors(NONE)
    try {
      await onSubmit({
        product_id: productId,
        code: product.label,
        warehouse_id: warehouseId,
        warehouse: warehouses.options.find((option) => option.value === warehouseId)?.label,
        sizes: all,
        quantities: Object.fromEntries(all.map((size) => [size.id, Number(quantities[size.id]) || 0])),
      })
      setSaving(false)
      if (detail) return
      setAdded(product.label)
      setProduct(null)
      setQuantities({})
    } catch (error) {
      setSaving(false)
      setErrors(error?.errors ? Object.values(error.errors).flat() : [errorReason(error)])
    }
  }

  const close = () => {
    if (!saving) onClose()
  }

  const table = () => {
    if (repeated) return <Text style={styles.error}>{`${product.label} ya está en el pedido: cambia sus cantidades desde la lista.`}</Text>
    if (!key) return null
    if (current.error) {
      return (
        <>
          <AlertBox message={current.error} style={{ marginBottom: 12 }} />
          <Button variant="light" size="sm" icon="refresh-cw" title="Intentar de nuevo" onPress={() => setAttempt((value) => value + 1)} />
        </>
      )
    }
    if (!current.data) {
      return (
        <View style={styles.center}>
          <Dots />
        </View>
      )
    }
    if (!shown.length) return <AlertBox message={`${product.label} no tiene unidades disponibles en esta bodega.`} />
    return (
      <>
        <SizeTable
          sizes={shown}
          labelWidth={84}
          cellWidth={58}
          rows={[
            { key: 'available', label: 'Disponible', values: available, total: shown.reduce((units, size) => units + (available[size.id] ?? 0), 0) },
            {
              key: 'ordered',
              label: 'Pedido',
              strong: true,
              total,
              cell: (size) => {
                const next = shown[shown.indexOf(size) + 1]
                return (
                  <TextInput
                    ref={(node) => {
                      inputs.current[size.id] = node
                    }}
                    style={[styles.input, over.includes(size) && styles.over]}
                    value={String(quantities[size.id] || '')}
                    onChangeText={(text) => change(size.id, text)}
                    keyboardType="number-pad"
                    maxLength={6}
                    selectTextOnFocus
                    editable={!saving}
                    returnKeyType={next ? 'next' : 'done'}
                    submitBehavior={next ? 'submit' : 'blurAndSubmit'}
                    onSubmitEditing={() => next && inputs.current[next.id]?.focus()}
                    accessibilityLabel={`Unidades de la talla ${size.name}, ${available[size.id] ?? 0} disponibles`}
                  />
                )
              },
            },
          ]}
        />
        {over.length ? <Text style={styles.error}>{`Pides más de lo disponible en: ${over.map((size) => size.name).join(', ')}.`}</Text> : null}
        {empty.length ? <Text style={styles.text}>{`Sin unidades: ${empty.map((size) => size.name).join(', ')}.`}</Text> : null}
      </>
    )
  }

  return (
    <Sheet
      title={detail ? 'Cambiar cantidades' : 'Agregar referencia'}
      text={summary}
      onClose={close}
      buttons={
        <>
          <Button title={added ? 'Listo' : 'Cerrar'} variant="light" style={{ flex: 1 }} onPress={close} disabled={saving} />
          <Button title={detail ? 'Guardar' : 'Agregar'} icon={detail ? 'save' : 'plus'} variant="save" style={{ flex: 2 }} loading={saving} disabled={!current.data || repeated || !total || over.length > 0} onPress={submit} />
        </>
      }
    >
      {added ? <Text style={styles.added}>{`${added} quedó en el pedido. Busca la siguiente o toca Listo.`}</Text> : null}
      {detail ? (
        <Text style={styles.name}>{detail.code}</Text>
      ) : (
        <>
          <WarehouseField warehouses={warehouses} required value={warehouseId} onChange={(id) => reset(() => setChosenWarehouse(id))} placeholder="Seleccione una bodega" />
          <SearchSelectField
            icon="hash"
            label="Referencia"
            required
            value={productId}
            current={product}
            search={references.search}
            onChange={(id) => reset(() => setProduct(references.find(id)))}
            placeholder="Busca la referencia"
            disabled={!canProducts || !warehouseId || saving}
          />
          {canProducts ? null : <FieldHint>Necesitas el permiso de listar productos para buscar referencias.</FieldHint>}
        </>
      )}
      {table()}
      {errors.map((message) => (
        <AlertBox key={message} message={message} style={{ marginTop: 12 }} />
      ))}
    </Sheet>
  )
}

export default DetailSheet
