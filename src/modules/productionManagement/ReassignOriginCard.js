import { Pressable, Text, TextInput, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius } from '../../theme/layout'
import { DESTINATIONS, curveOf } from './productionModel'
import { cascadeBalances, hasAssigned, remainingOf } from './reassignModel'

/**
 * Una orden de origen dentro de la reasignación. Tiene dos bloques: la curva disponible por talla (solo lectura, de
 * los destinos marcados) y el reparto a la orden destino (una celda por talla y destino, con el saldo a la vista).
 * Los destinos sin referencia no admiten unidades (como la web: la celda se deshabilita).
 */
const makeStyles = (t) => ({
  card: { backgroundColor: t.surface, borderRadius: radius.card, padding: 16, marginBottom: 14, gap: 12, ...cardShadow },
  head: { gap: 2 },
  title: { fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
  hint: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  label: { fontFamily: font.interBold, fontSize: 11, letterSpacing: 0.5, color: t.gray500 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: 12, borderRadius: radius.chip, borderWidth: 1, borderColor: t.border },
  chipOn: { backgroundColor: t.infoSoft, borderColor: t.navyText },
  chipLocked: { opacity: 0.6 },
  chipText: { fontFamily: font.poppinsSemi, fontSize: 12, color: t.gray700 },
  chipTextOn: { color: t.navyText },
  table: { gap: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  head2: { fontFamily: font.interBold, fontSize: 11, color: t.gray500 },
  size: { width: 56, fontFamily: font.montserratBold, fontSize: 13, color: t.textEmphasis },
  cell: { flex: 1, minWidth: 54, fontFamily: font.inter, fontSize: 13, color: t.gray700, textAlign: 'center' },
  cellOff: { color: t.gray300 },
  remaining: { width: 56, fontFamily: font.interSemi, fontSize: 12, textAlign: 'center' },
  input: {
    flex: 1,
    minWidth: 54,
    height: 40,
    borderWidth: 1,
    borderColor: t.border,
    borderRadius: 10,
    textAlign: 'center',
    fontFamily: font.montserratBold,
    fontSize: 14,
    color: t.textEmphasis,
    backgroundColor: t.surface,
  },
  inputOff: { backgroundColor: t.tertiaryBg, color: t.gray400 },
  rowHint: { width: 56, fontFamily: font.inter, fontSize: 11, color: t.gray500, textAlign: 'center' },
})

const ReassignOriginCard = ({ option, sizes, rows, grid, available, products, onToggleRow, onChangeQuantity, locked = false }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const curve = curveOf(option.order, option.sizes)
  const reference = curve.find((row) => row.reference)?.reference?.code ?? '—'
  // Con unidades repartidas no se cambian los destinos disponibles (la web deshabilita el check)
  const rowsLocked = locked || hasAssigned(grid)

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Text style={styles.title}>
          Lote {option.order.cut} · {reference}
        </Text>
        <Text style={styles.hint}>Orden de origen: de aquí salen las unidades que recibe la orden destino.</Text>
      </View>

      <Text style={styles.label}>DESTINOS QUE CUENTAN COMO DISPONIBLES</Text>
      <View style={styles.chips}>
        {DESTINATIONS.map((location) => {
          const on = Boolean(rows[location])
          return (
            <Pressable
              key={location}
              style={[styles.chip, on && styles.chipOn, rowsLocked && styles.chipLocked]}
              onPress={() => onToggleRow(location)}
              disabled={rowsLocked}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on, disabled: rowsLocked }}
              accessibilityLabel={`Destino ${location} de la orden de origen`}
            >
              <Feather name={on ? 'check-square' : 'square'} size={14} color={on ? theme.navyText : theme.gray500} />
              <Text style={[styles.chipText, on && styles.chipTextOn]}>{location}</Text>
            </Pressable>
          )
        })}
      </View>

      {rowsLocked && !locked ? <Text style={styles.hint}>Hay unidades repartidas: quítalas para cambiar los destinos disponibles.</Text> : null}

      <Text style={styles.label}>CURVA DISPONIBLE POR TALLA (STOCK ➔ QUEDA)</Text>
      <View style={styles.table}>
        <View style={styles.row}>
          <Text style={styles.size}> </Text>
          {DESTINATIONS.map((location) => (
            <Text key={location} style={[styles.cell, styles.head2]}>
              {location}
            </Text>
          ))}
          <Text style={styles.remaining}>Disponible</Text>
        </View>
        {sizes.map((size) => {
          const origin = curve.map((row) => row.sizes.find((item) => String(item.id) === String(size.id))?.quantity ?? 0)
          const after = cascadeBalances(curve, rows, grid, size.id)
          return (
            <View key={size.id} style={styles.row}>
              <Text style={styles.size}>{size.name}</Text>
              {DESTINATIONS.map((location, index) => (
                <Text key={location} style={[styles.cell, !rows[location] && styles.cellOff]}>
                  {after[location] !== origin[index] ? `${origin[index]} ➔ ` : ''}
                  <Text style={after[location] !== origin[index] ? { color: after[location] === 0 ? theme.danger : theme.successDark } : null}>
                    {after[location]}
                  </Text>
                </Text>
              ))}
              <Text style={[styles.remaining, { color: theme.textEmphasis }]}>{available[size.id] ?? 0}</Text>
            </View>
          )
        })}
      </View>

      <Text style={styles.label}>REPARTO A LA ORDEN DESTINO</Text>
      <View style={styles.table}>
        <View style={styles.row}>
          <Text style={styles.size}> </Text>
          {DESTINATIONS.map((location) => (
            <Text key={location} style={[styles.cell, styles.head2]} numberOfLines={1}>
              {location}
            </Text>
          ))}
          <Text style={styles.rowHint}>Saldo</Text>
        </View>
        {sizes.map((size) => {
          const saldo = remainingOf(available, grid, size.id)
          return (
            <View key={size.id} style={styles.row}>
              <Text style={styles.size}>{size.name}</Text>
              {DESTINATIONS.map((location) => {
                const editable = !locked && products[location] !== null && products[location] !== undefined
                return (
                  <TextInput
                    key={location}
                    style={[styles.input, !editable && styles.inputOff]}
                    value={grid[location][size.id] ? String(grid[location][size.id]) : ''}
                    onChangeText={(text) => {
                      if (text !== '' && !/^\d+$/.test(text)) return
                      onChangeQuantity(location, size.id, text)
                    }}
                    keyboardType="number-pad"
                    editable={editable}
                    selectTextOnFocus
                    accessibilityLabel={`${location} talla ${size.name}`}
                  />
                )
              })}
              <Text style={[styles.rowHint, { color: saldo < 0 ? theme.danger : theme.gray500 }]}>{saldo}</Text>
            </View>
          )
        })}
      </View>
      <Text style={styles.hint}>Un destino sin referencia no recibe unidades: primero elige su referencia arriba.</Text>
    </View>
  )
}

export default ReassignOriginCard
