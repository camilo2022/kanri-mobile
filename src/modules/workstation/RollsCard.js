import { Pressable, Text, TextInput, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius } from '../../theme/layout'
import { SelectField } from '../../components/forms'
import CardHead from './CardHead'
import { alreadyUsed, assignedOf, hasUsed, leftoverOf, metersText, rollLimit, targetLabel, usedOf } from './rollsModel'
import { formatNumber } from './workstationModel'

const makeStyles = (t) => ({
  card: { backgroundColor: t.surface, borderRadius: radius.card, padding: 16, gap: 14, ...cardShadow },
  total: { fontFamily: font.montserratBold, fontSize: 15, color: t.text },
  roll: { borderTopWidth: 1, borderTopColor: t.border, paddingTop: 12, gap: 10 },
  name: { fontFamily: font.montserratBold, fontSize: 15, color: t.text },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  fact: { flexGrow: 1, flexBasis: '30%', backgroundColor: t.gray50, borderRadius: 12, padding: 10, gap: 2 },
  factLabel: { fontFamily: font.interSemi, fontSize: 10, letterSpacing: 0.6, color: t.gray500 },
  factValue: { fontFamily: font.montserratBold, fontSize: 14, color: t.text },
  label: { fontFamily: font.inter, fontSize: 13, color: t.gray700 },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  input: {
    flex: 1,
    minHeight: 50,
    borderRadius: radius.input,
    borderWidth: 1,
    borderColor: t.border,
    backgroundColor: t.surface,
    fontFamily: font.montserratBold,
    fontSize: 18,
    color: t.text,
    textAlign: 'center',
    paddingVertical: 8,
  },
  invalid: { borderColor: t.danger },
  unit: { fontFamily: font.interSemi, fontSize: 14, color: t.gray600 },
  error: { fontFamily: font.inter, fontSize: 12, color: t.danger, lineHeight: 17 },
  pass: { backgroundColor: t.surfaceAlt, borderRadius: 12, padding: 12 },
  remove: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: t.dangerSoft },
  add: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 44, borderRadius: radius.button, borderWidth: 1.5, borderColor: t.blue },
  addText: { fontFamily: font.poppinsSemi, fontSize: 13, color: t.blueAccent },
})

/**
 * «Tela utilizada»: metros gastados de cada rollo de la orden (obligatorio para finalizar) y, si sobró de lo asignado, a
 * qué otras referencias de la misma tela se pasa. La tabla de la web se lee aquí como una tarjeta por rollo.
 *
 * @param {Array} rolls - Rollos de la orden
 * @param {Object} targets - { [id del rollo]: órdenes que pueden recibir lo que sobra }
 * @param {Object} used - { [id]: texto de los metros } · onUsed: (id, texto)
 * @param {boolean} complete - El lote quedó completo: solo así se puede pasar lo que sobra a otras referencias
 * @param {Object} errors - Errores del servidor por campo (`rolls.0.used`, `rolls.0.redistribute.1.quantity`…)
 * @param {Object} redistributed - { [id]: [{ production_order_id, quantity }] } · onRedistributed: (id, lista)
 */
const ErrorText = ({ messages }) => {
  const styles = useStyles(makeStyles)
  return messages?.length ? <Text style={styles.error}>{[messages].flat().join(' ')}</Text> : null
}

const RollsCard = ({ rolls, targets, used, onUsed, redistributed, onRedistributed, complete = true, errors = {}, busy }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const total = rolls.reduce((sum, roll) => sum + alreadyUsed(roll) + usedOf(used, roll), 0)
  return (
    <View style={styles.card}>
      <CardHead
        icon="disc"
        tint="teal"
        title="Tela utilizada"
        subtitle={rolls.some(hasUsed) ? 'Escribe solo los metros que se gastaron ahora: se suman a los ya utilizados.' : 'Escribe cuántos metros se gastaron de cada rollo.'}
        aside={<Text style={styles.total}>{formatNumber(total)} m</Text>}
      />
      {rolls.map((roll, position) => {
        const limit = rollLimit(roll)
        const errorOf = (field) => errors[`rolls.${position}.${field}`]
        const leftover = leftoverOf(used, roll)
        const entries = complete ? (redistributed[roll.id] ?? []) : []
        const options = targets?.[roll.id] ?? []
        const change = (target, values) => onRedistributed(roll.id, entries.map((entry, index) => (index === target ? { ...entry, ...values } : entry)))
        return (
          <View key={roll.id} style={styles.roll}>
            <Text style={styles.name}>{roll.model?.name ?? '—'}</Text>
            <View style={styles.facts}>
              {[
                ['ASIGNADO', assignedOf(roll)],
                ...(hasUsed(roll) ? [['YA UTILIZADO', alreadyUsed(roll)]] : []),
                ['MÁXIMO', limit],
                ['SOBRA', leftover],
              ].map(([label, value]) => (
                <View key={label} style={styles.fact}>
                  <Text style={styles.factLabel}>{label}</Text>
                  <Text style={styles.factValue}>{formatNumber(value)} m</Text>
                </View>
              ))}
            </View>
            <Text style={styles.label}>Metros utilizados</Text>
            <View style={styles.inputRow}>
              <TextInput
                style={[styles.input, errorOf('used') && styles.invalid]}
                keyboardType="decimal-pad"
                maxLength={9}
                value={used[roll.id] ?? ''}
                editable={!busy}
                selectTextOnFocus
                onChangeText={(text) => {
                  const value = metersText(text)
                  if (value !== null) onUsed(roll.id, value)
                }}
                onBlur={() => {
                  if (used[roll.id] === '') onUsed(roll.id, '0')
                }}
                accessibilityLabel={`Metros utilizados del rollo ${roll.model?.name ?? ''}`}
              />
              <Text style={styles.unit}>m</Text>
            </View>
            <ErrorText messages={errorOf('used')} />

            {entries.map((entry, index) => (
              <View key={index} style={styles.pass}>
                <SelectField
                  icon="shuffle"
                  label="Pasar a la referencia"
                  required
                  value={entry.production_order_id}
                  errors={errorOf(`redistribute.${index}.production_order_id`)}
                  onChange={(value) => change(index, { production_order_id: value })}
                  options={options
                    .filter((order) => order.id === entry.production_order_id || !entries.some((other) => other.production_order_id === order.id))
                    .map((order) => ({ label: targetLabel(order), value: order.id }))}
                  placeholder="Selecciona la referencia"
                />
                <View style={styles.inputRow}>
                  <TextInput
                    style={[styles.input, errorOf(`redistribute.${index}.quantity`) && styles.invalid]}
                    keyboardType="decimal-pad"
                    maxLength={9}
                    value={entry.quantity}
                    editable={!busy}
                    placeholder="Metros"
                    placeholderTextColor={theme.gray400}
                    onChangeText={(text) => {
                      const value = metersText(text)
                      if (value !== null) change(index, { quantity: value })
                    }}
                    accessibilityLabel="Metros que se pasan"
                  />
                  <Text style={styles.unit}>m</Text>
                  <Pressable
                    style={styles.remove}
                    onPress={() => onRedistributed(roll.id, entries.filter((_, other) => other !== index))}
                    accessibilityRole="button"
                    accessibilityLabel="Quitar esta redistribución"
                  >
                    <Feather name="trash-2" size={18} color={theme.dangerDark} />
                  </Pressable>
                </View>
                <ErrorText messages={errorOf(`redistribute.${index}.quantity`)} />
              </View>
            ))}
            <ErrorText messages={errorOf('redistribute')} />

            {complete && leftover > 0 && options.length > entries.length ? (
              <Pressable
                style={styles.add}
                onPress={() => onRedistributed(roll.id, [...entries, { production_order_id: null, quantity: '' }])}
                disabled={busy}
                accessibilityRole="button"
              >
                <Feather name="shuffle" size={16} color={theme.blueAccent} />
                <Text style={styles.addText}>Pasar lo que sobra a otra referencia</Text>
              </Pressable>
            ) : null}
          </View>
        )
      })}
    </View>
  )
}

export default RollsCard
