import { useState } from 'react'
import { Pressable, Text, TextInput, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { radius } from '../../theme/layout'
import { tintByKey } from '../../theme/tints'
import { SelectField } from '../../components/forms'
import Button from '../../components/Button'
import { fieldErrorsOf } from './productionModel'
import { curveTotal, needsStaraProduct, referenceOptionsOf, rowTotal, sizeTotal } from './orderFormModel'

/**
 * Curva editable de una orden (las 3 filas NACIONAL / MEDELLIN / STARA de la web): referencia por destino, cantidad
 * por talla, total del destino y, si la ficha tiene constructor de curva, el total a repartir (la web lo aplica al
 * pulsar Enter; aquí con el botón "Repartir"). Abajo, el total por talla y el total de la curva. STARA sin producto
 * asociado muestra "Agregar producto" (crea el producto STARA de la ficha).
 */
const DESTINATION_TINT = { NACIONAL: 'blue', MEDELLIN: 'green', STARA: 'amber' }

const makeStyles = (t) => ({
  block: { borderRadius: radius.card, borderWidth: 1, borderColor: t.border, padding: 12, marginBottom: 12, borderLeftWidth: 4 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  destination: { flex: 1, fontFamily: font.poppinsSemi, fontSize: 13, letterSpacing: 0.5 },
  total: { fontFamily: font.montserratBold, fontSize: 14, color: t.textEmphasis },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cell: { width: 64, alignItems: 'center', gap: 4 },
  cellLabel: { fontFamily: font.poppinsSemi, fontSize: 11, color: t.gray600 },
  cellInput: {
    width: 64,
    height: 44,
    borderRadius: radius.input,
    borderWidth: 1.5,
    borderColor: t.border,
    backgroundColor: t.surface,
    textAlign: 'center',
    fontFamily: font.montserrat,
    fontSize: 15,
    color: t.textEmphasis,
  },
  cellDisabled: { opacity: 0.45 },
  builderRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginTop: 10 },
  builderInput: {
    flex: 1,
    height: 42,
    borderRadius: radius.input,
    borderWidth: 1.5,
    borderColor: t.border,
    backgroundColor: t.surfaceAlt,
    paddingHorizontal: 12,
    fontFamily: font.montserrat,
    fontSize: 14,
    color: t.textEmphasis,
  },
  builderLabel: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginBottom: 4 },
  addStara: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 44,
    borderRadius: radius.input,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: t.navyText,
    marginBottom: 10,
  },
  addStaraText: { fontFamily: font.poppinsSemi, fontSize: 13, color: t.navyText },
  error: { fontFamily: font.inter, fontSize: 12, color: t.danger, marginTop: 6 },
  hint: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: 6 },
  totals: { borderRadius: radius.card, backgroundColor: t.surfaceAlt, padding: 12 },
  totalsTitle: { fontFamily: font.interBold, fontSize: 11, letterSpacing: 0.5, color: t.gray500, marginBottom: 6 },
  totalsLine: { fontFamily: font.inter, fontSize: 13, color: t.gray700 },
  totalsGrand: { fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis, marginTop: 6 },
})

const CurveEditor = ({
  sheet,
  sizes = [],
  curve,
  builder,
  staraProduct,
  error,
  readOnly,
  onChangeReference,
  onChangeQuantity,
  onApplyBuilder,
  onAddStara,
}) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  // Total que se escribe para repartir con el constructor, por destino (antes de "Repartir")
  const [builderTotals, setBuilderTotals] = useState({})
  const generalErrors = (error?.errors?.curve ?? []).map(String)

  return (
    <View>
      {curve.map((row) => {
        const tint = tintByKey(theme, DESTINATION_TINT[row.destination])
        const options = referenceOptionsOf(sheet, row.destination, staraProduct)
        const missingStara = row.destination === 'STARA' && needsStaraProduct(sheet, staraProduct)
        const hasReference = row.reference_id !== null && row.reference_id !== undefined
        const rowErrors = [...generalErrors, ...(error?.errors?.[`curve.${row.destination}`] ?? []).map(String)]
        const total = rowTotal(row)
        return (
          <View key={row.destination} style={[styles.block, { borderLeftColor: tint.fg, backgroundColor: tint.bg }]}>
            <View style={styles.head}>
              <Text style={[styles.destination, { color: tint.fg }]}>{row.destination}</Text>
              <Text style={styles.total}>{total} u.</Text>
            </View>

            {missingStara ? (
              <Pressable
                style={[styles.addStara, readOnly && styles.cellDisabled]}
                disabled={readOnly}
                onPress={onAddStara}
                accessibilityRole="button"
                accessibilityLabel="Agregar producto STARA"
              >
                <Feather name="plus" size={15} color={theme.navyText} />
                <Text style={styles.addStaraText}>Agregar producto</Text>
              </Pressable>
            ) : readOnly ? (
              <Text style={styles.totalsLine}>Referencia: {options.find((item) => item.value === row.reference_id)?.label ?? row.reference_code ?? '-'}</Text>
            ) : (
              <SelectField
                icon="tag"
                label="Referencia"
                value={row.reference_id ?? null}
                onChange={(value) => onChangeReference(row.destination, value, options.find((item) => item.value === value)?.label ?? null)}
                options={options}
              />
            )}

            <View style={styles.grid}>
              {sizes.map((size) => {
                const quantity = row.quantities.find((item) => item.size_id === size.id)?.quantity ?? 0
                const disabled = readOnly || !hasReference
                return (
                  <View key={size.id} style={styles.cell}>
                    <Text style={styles.cellLabel}>{size.name}</Text>
                    <TextInput
                      style={[styles.cellInput, disabled && styles.cellDisabled]}
                      editable={!disabled}
                      keyboardType="number-pad"
                      value={Number(quantity) === 0 ? '' : String(quantity)}
                      placeholder="0"
                      placeholderTextColor={theme.gray400}
                      onChangeText={(text) => {
                        if (/^\d*$/.test(text)) onChangeQuantity(row.destination, size.id, text === '' ? 0 : Number(text))
                      }}
                      accessibilityLabel={`${row.destination} talla ${size.name}`}
                    />
                  </View>
                )
              })}
            </View>

            {builder && !readOnly ? (
              <View>
                <View style={styles.builderRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.builderLabel}>Total a repartir con el constructor</Text>
                    <TextInput
                      style={[styles.builderInput, !hasReference && styles.cellDisabled]}
                      editable={hasReference}
                      keyboardType="number-pad"
                      value={String(builderTotals[row.destination] ?? (total > 0 ? total : ''))}
                      placeholder="Ej. 300"
                      placeholderTextColor={theme.gray400}
                      onChangeText={(text) => {
                        if (/^\d*$/.test(text)) setBuilderTotals((prev) => ({ ...prev, [row.destination]: text }))
                      }}
                    />
                  </View>
                  <Button
                    size="sm"
                    variant="add"
                    icon="divide-square"
                    title="Repartir"
                    disabled={!hasReference || builderTotals[row.destination] === undefined || builderTotals[row.destination] === ''}
                    onPress={() => {
                      onApplyBuilder(row.destination, builderTotals[row.destination])
                      setBuilderTotals((prev) => {
                        const next = { ...prev }
                        delete next[row.destination]
                        return next
                      })
                    }}
                  />
                </View>
              </View>
            ) : null}

            {!hasReference && !missingStara && !readOnly ? <Text style={styles.hint}>Elige la referencia para escribir cantidades.</Text> : null}
            {rowErrors.map((message, index) => (
              <Text key={index} style={styles.error}>
                {message}
              </Text>
            ))}
          </View>
        )
      })}

      <View style={styles.totals}>
        <Text style={styles.totalsTitle}>TOTAL POR TALLA</Text>
        <Text style={styles.totalsLine}>{sizes.map((size) => `${size.name}: ${sizeTotal(curve, size.id)}`).join('  ·  ') || 'Sin tallas'}</Text>
        <Text style={styles.totalsGrand}>Total de la curva: {curveTotal(curve)} u.</Text>
      </View>
      {fieldErrorsOf(error, 'production_order_details').length > 0
        ? fieldErrorsOf(error, 'production_order_details')
            .filter((message) => !/fecha/i.test(message))
            .map((message, index) => (
              <Text key={index} style={styles.error}>
                {message}
              </Text>
            ))
        : null}
    </View>
  )
}

export default CurveEditor
