import { Pressable, Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import Button from '../../components/Button'
import SizeStepper, { STEPPER_WIDTH } from '../../components/SizeStepper'
import SizeTable from '../../components/SizeTable'
import StatusPill from '../../components/StatusPill'
import { formatDate } from '../people/List'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius, size } from '../../theme/layout'
import { branchName, unitsText } from '../dispatch/dispatch'
import { Alert } from '../dispatch/Sheet'
import { orderedOf, totalOf } from './units'

/**
 * Un pedido que tiene la referencia aprobada. Al marcarlo se despacha lo pedido, y cada talla se puede cambiar.
 *
 * @param {Object} detail - Un elemento de /filter/orders
 * @param {Array} sizes - Tallas que se pueden despachar; vacío si no se conoce el inventario: solo se ve el total
 * @param {Object|undefined} units - { talla: unidades } a despachar; sin él no está marcado
 * @param {Object} [room] - { talla: unidades } que quedan en su bodega con todo lo marcado: el tope, como en la web
 * @param {Function} onChange - (unidades | undefined) => void
 * @param {string} [error]
 */
const makeStyles = (t) => ({
  card: { backgroundColor: t.surface, borderRadius: radius.card, borderWidth: 2, borderColor: t.surface, padding: 14, marginBottom: 12, gap: 8, ...cardShadow },
  selected: { borderColor: t.blue },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, minHeight: size.touch },
  check: { width: 28, height: 28, borderRadius: radius.xs, borderWidth: 2, borderColor: t.borderStrong, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  checkOn: { backgroundColor: t.blue, borderColor: t.blue },
  title: { fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
  company: { fontFamily: font.interSemi, fontSize: 14, color: t.textEmphasis },
  text: { fontFamily: font.inter, fontSize: 13, lineHeight: 18, color: t.textMuted },
  note: { fontFamily: font.inter, fontSize: 13, lineHeight: 18, color: t.text },
})

const OrderCard = ({ detail, sizes, warehouse, units, room, onChange, error, disabled }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const { order } = detail
  const ordered = orderedOf(detail)
  const selected = !!units
  // Lo más que puede llevar una talla: lo que queda en la bodega más lo que este pedido ya tiene
  const maxOf = (id) => Math.max(0, Number(room?.[id] ?? 0) + Number(units?.[id] ?? 0))
  // Lo pedido, hasta donde alcanza lo que queda
  const reachable = Object.fromEntries(Object.entries(ordered).map(([id, quantity]) => [id, Math.min(quantity, maxOf(id))]))
  const changed = selected && sizes.some((item) => (units[item.id] ?? 0) !== (reachable[item.id] ?? 0))
  const left = selected ? Object.fromEntries(sizes.map((item) => [item.id, (ordered[item.id] ?? 0) - (units[item.id] ?? 0)])) : {}
  const dispatch = [order.dispatch_type, order.dispatch_date && formatDate(order.dispatch_date)].filter(Boolean).join(' · ')

  return (
    <View style={[styles.card, selected && styles.selected]}>
      <Pressable
        style={styles.head}
        disabled={disabled}
        onPress={() => onChange(selected ? undefined : reachable)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: selected, disabled }}
        accessibilityLabel={`Pedido ${order.consecutive}, ${order.branch?.company?.name ?? ''}, ${unitsText(totalOf(ordered))}`}
      >
        <View style={[styles.check, selected && styles.checkOn]}>{selected ? <Feather name="check" size={18} color={theme.onBrand} /> : null}</View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.title}>{`Pedido ${order.consecutive}`}</Text>
          <Text style={styles.company}>{order.branch?.company?.name}</Text>
          <Text style={styles.text}>{`Sucursal: ${branchName(order.branch)}`}</Text>
          <Text style={styles.text}>{[warehouse, `Pedido el ${formatDate(order.created_at)}`].filter(Boolean).join(' · ')}</Text>
        </View>
      </Pressable>
      {dispatch ? <StatusPill label={`Despacho: ${dispatch}`} tone="info" dot={false} /> : null}
      {order.observation_seller ? <Text style={styles.note}>{`Vendedor: ${order.observation_seller}`}</Text> : null}
      {order.observation_managed ? <Text style={styles.note}>{`Cartera: ${order.observation_managed}`}</Text> : null}
      {sizes.length ? (
        <SizeTable
          sizes={selected ? sizes : sizes.filter((item) => ordered[item.id])}
          cellWidth={selected ? STEPPER_WIDTH + 9 : 46}
          rows={[
            { key: 'ordered', label: 'Pedido', values: ordered },
            ...(selected
              ? [
                  { key: 'units', label: 'Despachar', values: units, strong: true, cell: (item) => <SizeStepper label={`talla ${item.name}`} value={units[item.id] ?? 0} max={maxOf(item.id)} disabled={disabled} onChange={(quantity) => onChange({ ...units, [item.id]: quantity })} /> },
                  { key: 'left', label: 'Diferencia', values: left },
                ]
              : []),
          ]}
        />
      ) : (
        <Text style={styles.text}>{unitsText(totalOf(ordered))}</Text>
      )}
      {changed ? <Button variant="light" size="sm" icon="rotate-ccw" title="Volver a lo pedido" disabled={disabled} onPress={() => onChange(reachable)} /> : null}
      {error || (selected && !totalOf(units)) ? <Alert>{error ?? 'Debe llevar mínimo una unidad; si no la vas a despachar, desmarca el pedido.'}</Alert> : null}
    </View>
  )
}

export default OrderCard
