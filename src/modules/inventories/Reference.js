import { useEffect, useState } from 'react'
import { ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import EmptyState from '../../components/EmptyState'
import ErrorState from '../../components/ErrorState'
import InfoLine from '../../components/InfoLine'
import PageCard from '../../components/PageCard'
import SearchSelectField from '../../components/SearchSelectField'
import SizeTable from '../../components/SizeTable'
import Spinner from '../../components/Spinner'
import { FieldHint } from '../../components/crud/RecordForm'
import { useAuth } from '../../context/AuthContext'
import InventoriesService from '../../services/inventories.service'
import { useStyles } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { NAV_SPACE, navInsetOf } from '../../theme/layout'
import { errorReason } from '../../utils/errorReason'
import { canAny } from '../../utils/listPermissions'
import { nameWithCode } from '../../utils/nameWithCode'
import WarehouseField from './WarehouseField'

/** Unidades disponibles por talla de una referencia en una bodega de la sede en uso. */
// ProductAllRequest
export const PRODUCT_LISTS = ['products.all', 'technical_sheets.production_orders.store', 'technical_sheets.production_orders.update', 'technical_sheets.transformations.store', 'management.production.save', 'orders.store', 'orders.details.store', 'orders.details.store.seller', 'orders.details.store.managed']

const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12 },
  center: { alignItems: 'center', paddingVertical: 32 },
  text: { fontFamily: font.inter, fontSize: 13, lineHeight: 19, color: t.textMuted },
  table: { marginTop: 14 },
})

const Reference = ({ headquarterId, warehouses, warehouseId, onWarehouse, product, onProduct, references }) => {
  const insets = useSafeAreaInsets()
  const styles = useStyles(makeStyles)
  const { can } = useAuth()
  const canProducts = canAny(can, PRODUCT_LISTS)
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState({ key: null, data: null, error: null })
  const productId = product?.value ?? null
  // La respuesta guarda a qué consulta pertenece: si ya se pidió otra, no se muestra
  const key = productId && warehouseId ? [headquarterId, warehouseId, productId, attempt].join('-') : null

  useEffect(() => {
    if (!key) return
    let active = true
    InventoriesService.query({ headquarter_id: headquarterId, warehouse_id: warehouseId, product_id: productId })
      .then((response) => active && setState({ key, data: response.data, error: null }))
      .catch((error) => active && setState({ key, data: null, error }))
    return () => {
      active = false
    }
  }, [key, headquarterId, warehouseId, productId])

  const current = state.key === key ? state : { data: null, error: null }
  const errorsOf = (field) => current.error?.errors?.[field] ?? []
  const sizes = current.data?.sizes ?? []

  const result = () => {
    if (!key) return <EmptyState icon="search" title="Consulta una referencia" text="Elige la bodega y la referencia para ver sus unidades disponibles por talla." />
    if (errorsOf('warehouse_id').length || errorsOf('product_id').length) return null // el motivo sale en su campo
    if (current.error) return <ErrorState error={errorReason(current.error, 'No se pudo consultar la referencia')} onRetry={() => setAttempt((value) => value + 1)} />
    if (!current.data) {
      return (
        <View style={styles.center}>
          <Spinner />
        </View>
      )
    }
    return (
      <PageCard title={current.data.product?.product?.code ?? product.label}>
        <InfoLine first icon="tag" label="Marca" value={current.data.product?.product?.trademark?.name} />
        <InfoLine icon="archive" label="Bodega" value={nameWithCode(current.data.warehouse?.warehouse)} />
        <View style={styles.table}>
          {sizes.length ? (
            <SizeTable sizes={sizes.map((size) => ({ id: size.size_id, name: size.name }))} rows={[{ key: 'available', label: 'Disponible', values: Object.fromEntries(sizes.map((size) => [size.size_id, size.quantity])) }]} />
          ) : (
            <Text style={styles.text}>No tiene unidades disponibles en esta bodega.</Text>
          )}
        </View>
      </PageCard>
    )
  }

  return (
    <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: 24 + NAV_SPACE + navInsetOf(insets) }]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <PageCard>
        <WarehouseField warehouses={warehouses} required value={warehouseId} onChange={onWarehouse} errors={errorsOf('warehouse_id')} placeholder="Seleccione una bodega" />
        <SearchSelectField
          icon="hash"
          label="Referencia"
          required
          value={productId}
          current={product}
          search={references.search}
          onChange={(id) => onProduct(references.find(id))}
          errors={errorsOf('product_id')}
          placeholder="Seleccione una referencia"
          disabled={!canProducts}
        />
        {canProducts ? null : <FieldHint>Necesitas el permiso de listar productos para buscarla aquí. También puedes abrirla desde Existencias.</FieldHint>}
      </PageCard>
      {result()}
    </ScrollView>
  )
}

export default Reference
