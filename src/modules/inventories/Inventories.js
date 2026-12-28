import { useState } from 'react'
import { View } from 'react-native'
import EmptyState from '../../components/EmptyState'
import FilterChips from '../../components/FilterChips'
import HeadquarterBar from '../../components/HeadquarterBar'
import Spinner from '../../components/Spinner'
import { useAuth } from '../../context/AuthContext'
import { usePageAction } from '../../context/ChromeContext'
import useHeadquarter from '../../hooks/useHeadquarter'
import { canAny } from '../../utils/listPermissions'
import Reference from './Reference'
import Stock from './Stock'
import useReferences from './useReferences'
import useWarehouses from './useWarehouses'

/**
 * Inventario comercial de la sede en uso: las existencias de las bodegas del usuario y las unidades disponibles por talla de
 * una referencia. Al cambiar de sede se vuelve a pedir todo; la bodega elegida se conserva solo si también es de la nueva.
 */
// InventoryQueryRequest: quien arma el detalle de un pedido también puede consultar
const QUERY = ['inventories.query', 'orders.store', 'orders.details.store', 'orders.details.store.seller', 'orders.details.store.managed']

const Inventories = () => {
  const { can } = useAuth()
  const { headquarters, headquarter_id, loading } = useHeadquarter()
  const warehouses = useWarehouses(headquarter_id)
  const canList = can('inventories.all')
  const canQuery = canAny(can, QUERY)
  const [view, setView] = useState(canList ? 'stock' : 'reference')
  const [chosen, setChosen] = useState(null) // { id, headquarter_id }
  const [product, setProduct] = useState(null) // { value, label }
  const references = useReferences()

  usePageAction('Inventario')

  const own = warehouses.options
  // Si no se sabe cuáles bodegas son de la sede, la elegida en otra sede se suelta
  const kept = warehouses.exact || chosen?.headquarter_id === headquarter_id ? chosen?.id : null
  const warehouseId = own.find((option) => option.value === kept)?.value ?? (own.length === 1 ? own[0].value : null)
  const choose = (id) => setChosen(id ? { id, headquarter_id } : null)
  const shared = { headquarterId: headquarter_id, warehouses, warehouseId, onWarehouse: choose }

  const content = () => {
    if (!canList && !canQuery) return <EmptyState icon="lock" tint="amber" title="Sin permiso" text="Necesitas el permiso de listar inventarios o el de consultar unidades de una referencia." />
    if (!headquarters.length) return <EmptyState icon="map-pin" tint="amber" title="No tienes sedes asignadas" text="El inventario se consulta por sede: pide que te den acceso a la tuya." />
    if (loading || warehouses.loading) {
      return (
        <View style={{ alignItems: 'center', paddingVertical: 48 }}>
          <Spinner screen />
        </View>
      )
    }
    if (!own.length) return <EmptyState icon="archive" tint="amber" title="Sin bodegas en esta sede" text="No tienes bodegas asignadas en esta sede." />
    if (view === 'reference') return <Reference key={headquarter_id} {...shared} product={product} onProduct={setProduct} references={references} />
    return (
      <Stock
        key={headquarter_id}
        {...shared}
        onReference={
          canQuery
            ? (row) => {
                setProduct({ value: row.product.id, label: row.product.code })
                choose(row.warehouse.id)
                setView('reference')
              }
            : undefined
        }
      />
    )
  }

  return (
    <View style={{ flex: 1 }}>
      <View style={{ paddingHorizontal: 12, gap: 12, marginBottom: 12 }}>
        <HeadquarterBar />
        {canList && canQuery ? (
          <FilterChips
            options={[
              { value: 'stock', label: 'Existencias', icon: 'archive' },
              { value: 'reference', label: 'Por referencia', icon: 'search' },
            ]}
            value={view}
            onChange={setView}
          />
        ) : null}
      </View>
      {content()}
    </View>
  )
}

export default Inventories
