import { Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import PageCard from '../../components/PageCard'
import SizeTable from '../../components/SizeTable'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { radius } from '../../theme/layout'
import { systemLabel } from '../dispatch/dispatch'
import { curveProblem, percentNumber, percentOf, remainingOf, sourceProblem, toneOf, totalOf } from './units'

/**
 * Inventario de la referencia en una bodega: lo que dice cada sistema, lo comprometido, lo disponible y lo que quedaría con lo
 * que se está filtrando.
 *
 * @param {Object} stock - Un elemento de `warehouses` de /filter/inventory
 * @param {Object} requested - { talla: unidades } que se van a despachar de esta bodega
 * @param {Array} sizes - Tallas que se muestran
 */
const makeStyles = (t) => ({
  notice: { flexDirection: 'row', gap: 8, borderRadius: radius.input, padding: 10, marginBottom: 10 },
  noticeText: { flex: 1, fontFamily: font.inter, fontSize: 13, lineHeight: 18 },
  left: { fontFamily: font.montserratBold, fontSize: 13 },
  percent: { fontFamily: font.interSemi, fontSize: 11 },
  success: { color: t.successDark },
  warning: { color: t.tints.orange.fg },
  danger: { color: t.dangerDark },
  successBox: { backgroundColor: t.successSoft },
  warningBox: { backgroundColor: t.tints.orange.bg },
  dangerBox: { backgroundColor: t.dangerSoft },
})

const NOTICE_ICONS = { success: 'check-circle', warning: 'alert-triangle', danger: 'alert-circle' }

const Notice = ({ tone, children }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const color = { success: theme.successDark, warning: theme.tints.orange.fg, danger: theme.dangerDark }[tone]
  return (
    <View style={[styles.notice, styles[`${tone}Box`]]}>
      <Feather name={NOTICE_ICONS[tone]} size={16} color={color} />
      <Text style={[styles.noticeText, styles[tone]]}>{children}</Text>
    </View>
  )
}

const WarehouseStock = ({ stock, requested, sizes }) => {
  const styles = useStyles(makeStyles)
  const filtering = totalOf(requested) > 0
  const left = remainingOf(stock.available, requested)
  const available = totalOf(stock.available)
  const total = available - totalOf(requested)
  const curve = curveProblem(stock.available, requested, sizes)
  const short = sizes.filter((size) => (left[size.id] ?? 0) < 0)
  const totalPercent = percentNumber(total, available)
  // Rojo si no alcanza o daña la curva; una talla sin disponible no se compara
  const toneFor = (size) => {
    if ((left[size.id] ?? 0) < 0 || curve?.sizes.includes(String(size.id))) return 'danger'
    const had = Number(stock.available?.[size.id] ?? 0)
    return had > 0 ? toneOf(percentNumber(left[size.id] ?? 0, had), totalPercent) : null
  }
  const summary = short.length || curve ? 'danger' : total === 0 ? 'warning' : 'success'

  return (
    <PageCard title={stock.warehouse?.name}>
      {stock.sources.map((source) => {
        const problem = sourceProblem(source)
        return problem ? <Notice key={source.system} tone={source.status === 'sin_informacion' ? 'warning' : 'danger'}>{`${systemLabel(source.system)} ${problem}: no se está sumando.`}</Notice> : null
      })}
      <SizeTable
        sizes={sizes}
        labelWidth={104}
        cellWidth={50}
        rows={[
          ...stock.sources.map((source) => ({ key: source.system, label: systemLabel(source.system), values: source.sizes })),
          { key: 'committed', label: 'Comprometido', values: stock.committed },
          { key: 'available', label: 'Disponible', values: stock.available, strong: true },
          ...(filtering
            ? [
                { key: 'requested', label: 'A despachar', values: requested },
                { key: 'left', label: 'Restante', values: left, total, strong: true, cell: (size) => <Text style={[styles.left, styles[toneFor(size)]]}>{left[size.id] ?? 0}</Text> },
                { key: 'percent', label: 'Queda (%)', values: {}, totalText: percentOf(total, available), cell: (size) => <Text style={[styles.percent, styles[toneFor(size)]]}>{percentOf(left[size.id] ?? 0, stock.available?.[size.id])}</Text> },
              ]
            : []),
        ]}
      />
      {filtering ? (
        <View style={{ marginTop: 10 }}>
          <Notice tone={summary}>
            {short.length ? `No alcanza en la talla ${short.map((size) => size.name).join(', ')}: baja las cantidades.` : (curve?.message ?? `Restante: ${total.toLocaleString('es-CO')} de ${available.toLocaleString('es-CO')} (${percentOf(total, available)}).`)}
          </Notice>
        </View>
      ) : null}
    </PageCard>
  )
}

export default WarehouseStock
