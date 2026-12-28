import { useCallback, useEffect, useState } from 'react'
import { ScrollView, Text, View } from 'react-native'
import Button from '../../components/Button'
import EmptyState from '../../components/EmptyState'
import ErrorState from '../../components/ErrorState'
import FormScreen from '../../components/FormScreen'
import HeadquarterBar from '../../components/HeadquarterBar'
import PageCard from '../../components/PageCard'
import PressableScale from '../../components/PressableScale'
import SearchSelectField from '../../components/SearchSelectField'
import Spinner from '../../components/Spinner'
import { FieldLabel } from '../../components/forms'
import { useAuth } from '../../context/AuthContext'
import { usePageAction } from '../../context/ChromeContext'
import { useConfirm } from '../../context/ConfirmContext'
import { DISCARD_QUESTION } from '../../hooks/useDiscardGuard'
import useHeadquarter from '../../hooks/useHeadquarter'
import FilterService from '../../services/filter.service'
import { useStyles } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { NAV_SPACE, radius, size } from '../../theme/layout'
import { errorReason } from '../../utils/errorReason'
import useWarehouses from '../inventories/useWarehouses'
import { unitsText } from '../dispatch/dispatch'
import ReferenceFilter from './ReferenceFilter'
import ResultSheet from './ResultSheet'

/**
 * Filtro: se recorren las referencias con pedidos aprobados en las bodegas de la sede y, en cada una, se decide a qué pedidos
 * se les despacha y cuánto según el inventario. Al guardar quedan en las órdenes de despacho.
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingTop: 4, paddingBottom: 32 + NAV_SPACE },
  center: { alignItems: 'center', paddingVertical: 48 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: size.touch, justifyContent: 'center', paddingHorizontal: 16, borderRadius: radius.chip, backgroundColor: t.surfaceAlt, borderWidth: 1, borderColor: t.border },
  chipOn: { backgroundColor: t.blue, borderColor: t.blue },
  chipText: { fontFamily: font.poppinsSemi, fontSize: 13, color: t.gray600 },
  chipTextOn: { color: t.onBrand },
  text: { fontFamily: font.inter, fontSize: 13, lineHeight: 19, color: t.textMuted },
  position: { textAlign: 'center', marginBottom: 12 },
  steps: { flexDirection: 'row', gap: 12 },
})

const plain = (text) => text.replace(/[-\s]/g, '').toLowerCase()

const HeadquarterFilter = ({ headquarterId }) => {
  const styles = useStyles(makeStyles)
  const confirm = useConfirm()
  const warehouses = useWarehouses(headquarterId)
  const [picked, setPicked] = useState(null) // bodegas elegidas; null mientras no se toque
  const [state, setState] = useState({ key: null, references: [], error: null })
  const [productId, setProductId] = useState(null)
  const [next, setNext] = useState(null) // la que sigue si la actual se acaba al guardar
  const [version, setVersion] = useState(0) // cambia al guardar, para volver a pedir todo
  const [dirty, setDirty] = useState(false)
  const [result, setResult] = useState(null)

  // Todas las de la sede; si no se sabe cuáles son de la sede (sin permiso de listar bodegas), se eligen a mano
  const initial = warehouses.exact || warehouses.options.length === 1 ? warehouses.options.map((option) => option.value) : []
  const chosen = warehouses.loading ? [] : (picked ?? initial)
  const ids = chosen.join()
  const key = `${ids}|${version}`

  const load = useCallback(() => {
    if (!ids) return undefined
    let active = true
    FilterService.references({ headquarter_id: headquarterId, warehouse_ids: ids.split(',').map(Number) })
      .then((response) => active && setState({ key, references: response.data?.references ?? [], error: null }))
      .catch((error) => active && setState({ key, references: [], error: errorReason(error, 'No se pudieron cargar las referencias') }))
    return () => {
      active = false
    }
  }, [headquarterId, ids, key])
  useEffect(() => load(), [load])

  const { references } = state
  const loading = !!ids && state.key !== key
  // La que se estaba viendo; si ya no tiene pedidos, la que venía después (o la primera)
  const positionOf = (id) => references.findIndex((item) => item.product.id === id)
  const found = positionOf(productId) >= 0 ? positionOf(productId) : positionOf(next)
  const index = Math.max(found, 0)
  const current = references[index]

  // Con pedidos marcados sin guardar, pregunta antes de cambiar de referencia o de bodegas
  const leave = async (action) => {
    if (dirty && !(await confirm({ ...DISCARD_QUESTION, message: 'Tienes pedidos marcados sin guardar en esta referencia. Si la cambias, se perderán.', question: '¿Deseas cambiarla sin guardar?', confirmText: 'Sí, cambiar' }))) return
    setDirty(false)
    action()
  }
  const go = (position) => leave(() => setProductId(references[position].product.id))
  const toggle = (id) => leave(() => setPicked(chosen.includes(id) ? chosen.filter((item) => item !== id) : [...chosen, id]))

  const optionOf = (item) => ({ value: item.product.id, label: `${item.product.code} · ${item.details} ${item.details === 1 ? 'pedido' : 'pedidos'} · ${unitsText(item.units)}` })
  const search = async (text) => references.filter((item) => plain(item.product.code).includes(plain(text ?? ''))).map(optionOf)

  const saved = (orders) => {
    setProductId(current.product.id)
    setNext(references[index + 1]?.product.id ?? references[index - 1]?.product.id ?? null)
    setVersion((value) => value + 1)
    setResult(orders)
  }

  const header = (
    <>
      <PageCard>
        <FieldLabel icon="archive" label="Bodegas" required />
        <View style={styles.chips}>
          {warehouses.options.map((option) => {
            const on = chosen.includes(option.value)
            return (
              <PressableScale key={option.value} scaleTo={0.95} style={[styles.chip, on && styles.chipOn]} onPress={() => toggle(option.value)} accessibilityRole="checkbox" accessibilityState={{ checked: on }}>
                <Text style={[styles.chipText, on && styles.chipTextOn]}>{option.label}</Text>
              </PressableScale>
            )
          })}
        </View>
        {warehouses.exact ? null : <Text style={[styles.text, { marginTop: 8 }]}>Salen todas tus bodegas: elige solo las de la sede en uso.</Text>}
      </PageCard>
      {current && !loading ? (
        <PageCard>
          <SearchSelectField icon="tag" label="Referencia" value={current.product.id} current={optionOf(current)} search={search} onChange={(id) => leave(() => setProductId(id))} />
          <Text style={[styles.text, styles.position]}>{`${index + 1} de ${references.length} referencias con pedidos aprobados`}</Text>
          <View style={styles.steps}>
            <Button style={{ flex: 1 }} variant="light" icon="chevron-left" title="Anterior" disabled={index === 0} onPress={() => go(index - 1)} />
            <Button style={{ flex: 1 }} variant="light" icon="chevron-right" title="Siguiente" disabled={index === references.length - 1} onPress={() => go(index + 1)} />
          </View>
        </PageCard>
      ) : null}
    </>
  )

  return (
    <FormScreen dirty={dirty}>
      {current && !loading ? (
        <ReferenceFilter key={`${current.product.id}|${key}`} headquarterId={headquarterId} warehouseIds={chosen} product={current.product} header={header} onDirty={setDirty} onSaved={saved} />
      ) : (
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          {warehouses.options.length ? header : null}
          {warehouses.loading || loading ? (
            <View style={styles.center}>
              <Spinner screen />
            </View>
          ) : !warehouses.options.length ? (
            <EmptyState icon="archive" tint="amber" title="No tienes bodegas en esta sede" text="Pide que te asignen las bodegas que vas a filtrar." />
          ) : !ids ? (
            <EmptyState icon="archive" title="Elige una bodega" text="Se muestran las referencias con pedidos aprobados de las bodegas que marques." />
          ) : state.error ? (
            <ErrorState error={state.error} onRetry={() => setVersion((value) => value + 1)} />
          ) : (
            <EmptyState icon="check-circle" title="No hay nada por filtrar" text="Ninguna referencia tiene pedidos aprobados en estas bodegas." />
          )}
        </ScrollView>
      )}
      {result ? <ResultSheet orders={result} onClose={() => setResult(null)} /> : null}
    </FormScreen>
  )
}

const FilterScreen = () => {
  const { can } = useAuth()
  const { headquarters, headquarter_id, loading } = useHeadquarter()

  usePageAction('Filtrar Pedidos')

  return (
    <View style={{ flex: 1 }}>
      <HeadquarterBar style={{ marginHorizontal: 12, marginBottom: 12 }} />
      {!can('filter.references') ? (
        <EmptyState icon="lock" tint="amber" title="Sin permiso" text="No tienes permiso para filtrar pedidos." />
      ) : !headquarters.length ? (
        <EmptyState icon="map-pin" tint="amber" title="No tienes sedes asignadas" text="El filtro se hace por sede: pide que te den acceso a la tuya." />
      ) : loading || !headquarter_id ? (
        <View style={{ alignItems: 'center', paddingVertical: 48 }}>
          <Spinner screen />
        </View>
      ) : (
        <HeadquarterFilter key={headquarter_id} headquarterId={headquarter_id} />
      )}
    </View>
  )
}

export default FilterScreen
