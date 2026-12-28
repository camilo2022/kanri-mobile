import { useCallback, useEffect, useState } from 'react'
import { Text, View } from 'react-native'
import Button from '../../components/Button'
import EmptyState from '../../components/EmptyState'
import ErrorState from '../../components/ErrorState'
import { FormFooter, FormScroll } from '../../components/FormScreen'
import SectionTitle from '../../components/SectionTitle'
import Spinner from '../../components/Spinner'
import { useAuth } from '../../context/AuthContext'
import { useConfirm } from '../../context/ConfirmContext'
import FilterService from '../../services/filter.service'
import { useStyles } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { errorReason } from '../../utils/errorReason'
import { unitsText } from '../dispatch/dispatch'
import { Alert } from '../dispatch/Sheet'
import OrderCard from './OrderCard'
import WarehouseStock from './WarehouseStock'
import { addUnits, orderedOf, remainingOf, totalOf } from './units'

/**
 * Una referencia del filtro: su inventario por bodega, los pedidos que la tienen aprobada y Guardar. Se monta de nuevo con cada
 * referencia (`key`).
 *
 * @param {number} headquarterId
 * @param {number[]} warehouseIds
 * @param {{ id: number, code: string }} product
 * @param {React.ReactNode} header - Bodegas y navegación entre referencias
 * @param {Function} onDirty - (hay pedidos marcados sin guardar) => void
 * @param {Function} onSaved - (órdenes de despacho resultantes) => void
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingTop: 4 },
  center: { alignItems: 'center', paddingVertical: 40, gap: 8 },
  text: { fontFamily: font.inter, fontSize: 13, lineHeight: 19, color: t.textMuted, textAlign: 'center' },
  summary: { fontFamily: font.montserratBold, fontSize: 13, color: t.textEmphasis, textAlign: 'center', marginBottom: 8 },
})

/** Cada consulta con su propio estado: una puede fallar o tardar sin frenar la otra. */
const EMPTY = { data: null, error: null }

const ReferenceFilter = ({ headquarterId, warehouseIds, product, header, onDirty, onSaved }) => {
  const styles = useStyles(makeStyles)
  const { can } = useAuth()
  const confirm = useConfirm()
  const [inventory, setInventory] = useState(EMPTY)
  const [orders, setOrders] = useState(EMPTY)
  const [selection, setSelection] = useState({}) // { referenciaDelPedido: { talla: unidades } }
  const [errors, setErrors] = useState({ details: {}, general: null })
  const [saving, setSaving] = useState(false)
  const seesInventory = can('filter.inventory')
  const seesOrders = can('filter.orders')
  const warehouses = warehouseIds.join()

  const load = useCallback(
    (what) => {
      const params = { headquarter_id: headquarterId, product_id: product.id, warehouse_ids: warehouses.split(',').map(Number) }
      if (what !== 'orders' && seesInventory) {
        FilterService.inventory(params)
          .then((response) => setInventory({ data: response.data, error: null }))
          .catch((error) => setInventory({ data: null, error: errorReason(error, 'No se pudo consultar el inventario') }))
      }
      if (what !== 'inventory' && seesOrders) {
        FilterService.orders(params)
          .then((response) => setOrders({ data: response.data?.order_details ?? [], error: null }))
          .catch((error) => setOrders({ data: null, error: errorReason(error, 'No se pudieron cargar los pedidos') }))
      }
    },
    [headquarterId, product.id, warehouses, seesInventory, seesOrders],
  )
  useEffect(() => {
    load()
  }, [load])

  const details = orders.data ?? []
  const chosen = details.filter((detail) => selection[detail.id])
  const dirty = chosen.length > 0
  useEffect(() => {
    onDirty(dirty)
    return () => onDirty(false)
  }, [dirty, onDirty])

  // Solo las tallas con unidades en alguna parte (inventario, comprometido o pedidos)
  const stocks = inventory.data?.warehouses ?? []
  const everywhere = addUnits([...stocks.flatMap((stock) => [stock.stock, stock.committed]), ...details.map(orderedOf)])
  const sizes = (inventory.data?.sizes ?? []).filter((size) => everywhere[size.id])

  const requestedOf = (warehouseId) => addUnits(chosen.filter((detail) => detail.warehouse_id === warehouseId).map((detail) => selection[detail.id]))
  // Lo que queda en cada bodega con lo marcado: { bodega: { talla: unidades } }
  const leftBy = Object.fromEntries(stocks.map((stock) => [stock.warehouse.id, remainingOf(stock.available, requestedOf(stock.warehouse.id))]))
  const negative = Object.values(leftBy).some((left) => Object.values(left).some((quantity) => quantity < 0))
  const empty = chosen.some((detail) => !totalOf(selection[detail.id]))
  const units = chosen.reduce((total, detail) => total + totalOf(selection[detail.id]), 0)

  const change = (id, next) => {
    setSelection((current) => {
      const { [id]: _, ...rest } = current
      return next ? { ...rest, [id]: next } : rest
    })
    setErrors((current) => ({ details: { ...current.details, [id]: undefined }, general: null }))
  }

  const save = async () => {
    if (saving) return
    const ok = await confirm({
      icon: 'question',
      title: 'Guardar Filtro',
      message: `Se comprometen ${unitsText(units)} de ${chosen.length} ${chosen.length === 1 ? 'pedido' : 'pedidos'} en sus órdenes de despacho:`,
      emphasis: product.code,
      question: '¿Deseas continuar?',
      confirmText: 'Sí, guardar',
      cancelText: 'No, volver',
      success: true,
    })
    if (!ok) return
    setSaving(true)
    setErrors({ details: {}, general: null })
    try {
      const response = await FilterService.store({
        headquarter_id: headquarterId,
        product_id: product.id,
        details: chosen.map((detail) => ({ order_detail_id: detail.id, quantities: Object.entries(selection[detail.id]).map(([size_id, quantity]) => ({ size_id: Number(size_id), quantity })) })),
      })
      onDirty(false)
      onSaved((Array.isArray(response.data) ? response.data : []).map((item) => item.dispatch_order))
    } catch (failure) {
      // `details.N…` es el pedido N de los que se enviaron; lo demás va arriba de Guardar
      const byDetail = {}
      const general = []
      for (const [key, messages] of Object.entries(failure?.errors ?? {})) {
        const detail = chosen[Number(key.match(/^details\.(\d+)/)?.[1] ?? -1)]
        if (detail) byDetail[detail.id] ??= [].concat(messages)[0]
        else general.push(...[].concat(messages))
      }
      if (!Object.keys(byDetail).length && !general.length) general.push(errorReason(failure, 'No se pudo guardar el filtro'))
      if (Object.keys(byDetail).length && !general.length) general.push('Revisa los pedidos marcados en rojo.')
      setErrors({ details: byDetail, general: general.join('\n') })
      setSaving(false)
      // El inventario pudo cambiar mientras se filtraba
      load('inventory')
    }
  }

  const waiting = (text) => (
    <View style={styles.center}>
      <Spinner />
      <Text style={styles.text}>{text}</Text>
    </View>
  )

  const names = new Map(stocks.map((stock) => [stock.warehouse.id, stock.warehouse.name]))
  const loadingInventory = !inventory.data && !inventory.error
  const canSave = can('filter.store') && seesInventory

  return (
    <>
      <FormScroll contentContainerStyle={styles.scroll}>
        {header}
        <SectionTitle title="Inventario" />
        {!seesInventory ? (
          <Text style={styles.text}>No tienes permiso para ver el inventario.</Text>
        ) : inventory.error ? (
          <ErrorState
            error={inventory.error}
            onRetry={() => {
              setInventory(EMPTY)
              load('inventory')
            }}
          />
        ) : loadingInventory ? (
          waiting('Consultando Siesa, Visual TNS y Kanri...')
        ) : (
          stocks.map((stock) => <WarehouseStock key={stock.warehouse.id} stock={stock} sizes={sizes} requested={requestedOf(stock.warehouse.id)} />)
        )}

        <SectionTitle title={orders.data ? `Pedidos (${details.length})` : 'Pedidos'} />
        {!seesOrders ? (
          <Text style={styles.text}>No tienes permiso para ver los pedidos.</Text>
        ) : orders.error ? (
          <ErrorState
            error={orders.error}
            onRetry={() => {
              setOrders(EMPTY)
              load('orders')
            }}
          />
        ) : !orders.data || (loadingInventory && seesInventory) ? (
          waiting('Cargando pedidos...')
        ) : details.length === 0 ? (
          <EmptyState icon="shopping-cart" title="Sin pedidos por filtrar" text="Otra persona pudo filtrar esta referencia." />
        ) : (
          details.map((detail) => (
            <OrderCard
              key={detail.id}
              detail={detail}
              sizes={sizes}
              warehouse={warehouseIds.length > 1 ? names.get(detail.warehouse_id) : null}
              units={selection[detail.id]}
              room={leftBy[detail.warehouse_id]}
              onChange={(next) => change(detail.id, next)}
              error={errors.details[detail.id]}
              disabled={saving || !canSave || !inventory.data}
            />
          ))
        )}
      </FormScroll>

      {canSave && dirty ? (
        <FormFooter>
          {errors.general ? <Alert>{errors.general}</Alert> : null}
          <Text style={styles.summary}>{`${chosen.length} ${chosen.length === 1 ? 'pedido' : 'pedidos'} · ${unitsText(units)}`}</Text>
          <Button variant="save" icon="save" title={negative ? 'Hay tallas que no alcanzan' : empty ? 'Hay un pedido sin unidades' : 'Guardar'} loading={saving} disabled={negative || empty || !inventory.data} onPress={save} />
        </FormFooter>
      ) : null}
    </>
  )
}

export default ReferenceFilter
