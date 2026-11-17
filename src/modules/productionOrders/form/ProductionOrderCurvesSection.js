import { Text, TextInput, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useStyles, useTheme } from '../../../theme/ThemeContext'
import { font } from '../../../theme/fonts'
import { cardShadow, radius } from '../../../theme/layout'
import Button from '../../../components/Button'
import { SelectField } from '../../../components/forms'
import {
  DESTINATION_LABELS,
  MAX_GROUPS,
  differenceBySize,
  sizeTotal,
  sumSizes,
} from './productionOrderFormModel'

/**
 * Bloques de curva del formulario: curva por destino (la tabla de TableCurveSpecifications de la web), agrupaciones de
 * tela (TableCurveGroupings), largos por agrupación (TableLengthCurveGroup) e indicadores (las tarjetas de metros).
 * La web muestra tablas anchas; aquí cada talla es una casilla dentro de una tarjeta, sin desplazamiento horizontal.
 */
const makeStyles = (t) => ({
  card: { backgroundColor: t.tertiaryBg, borderRadius: 14, borderWidth: 1, borderColor: t.border, padding: 12, marginBottom: 12 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  cardTitle: { flex: 1, fontFamily: font.montserratBold, fontSize: 14, color: t.textEmphasis },
  cardSub: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginBottom: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  size: { width: '31%', flexGrow: 1, borderRadius: 12, borderWidth: 1, borderColor: t.border, backgroundColor: t.surface, paddingHorizontal: 10, paddingVertical: 6 },
  sizeDisabled: { opacity: 0.45 },
  sizeName: { fontFamily: font.interSemi, fontSize: 11, color: t.textMuted },
  sizeInput: { fontFamily: font.montserratBold, fontSize: 16, color: t.textEmphasis, paddingVertical: 2, padding: 0 },
  totalRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 },
  totalLabel: { fontFamily: font.interBold, fontSize: 11, letterSpacing: 0.6, color: t.gray500 },
  totalValue: { fontFamily: font.montserratBold, fontSize: 16, color: t.textEmphasis },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6, minWidth: 74, alignItems: 'center' },
  chipName: { fontFamily: font.interSemi, fontSize: 11, color: t.gray600 },
  chipValue: { fontFamily: font.montserratBold, fontSize: 13 },
  badge: { borderRadius: 999, backgroundColor: t.infoSoft, paddingHorizontal: 10, paddingVertical: 4 },
  badgeText: { fontFamily: font.montserratBold, fontSize: 12, color: t.navyText },
  sizesText: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: 6 },
  note: { fontFamily: font.inter, fontSize: 13, color: t.gray600, lineHeight: 19, marginBottom: 8 },
  errorBox: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginTop: 6 },
  errorText: { flex: 1, fontFamily: font.inter, fontSize: 12, color: t.danger },
  kpis: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 12 },
  kpi: { flexGrow: 1, minWidth: '45%', borderRadius: radius.card, padding: 14, backgroundColor: t.surface, ...cardShadow },
  kpiLabel: { fontFamily: font.interBold, fontSize: 10, letterSpacing: 0.6, color: t.gray500 },
  kpiValue: { fontFamily: font.montserratBold, fontSize: 20, color: t.textEmphasis, marginTop: 4 },
  addRow: { alignSelf: 'flex-start', marginBottom: 12 },
  inlineAction: { minHeight: 36, minWidth: 36, alignItems: 'center', justifyContent: 'center' },
})

// Solo dígitos para cantidades (la web no deja escribir e, +, -, punto ni coma)
const onlyDigits = (text) => text.replace(/\D/g, '')

// Largo con decimales: dígitos y un punto (la web usa la misma expresión)
const decimalText = (text) => (/^\d*(\.\d*)?$/.test(text) ? text : null)

const ErrorList = ({ messages }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  if (!messages?.length) return null
  return messages.map((message, index) => (
    <View key={index} style={styles.errorBox}>
      <Feather name="alert-circle" size={13} color={theme.danger} style={{ marginTop: 2 }} />
      <Text style={styles.errorText}>{message}</Text>
    </View>
  ))
}

// Casilla de una talla: el valor 0 se muestra vacío con 0 de pista, como el campo de la web al enfocarlo
const SizeInput = ({ name, value, disabled, decimal = false, onChangeText, onBlur }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  return (
    <View style={[styles.size, disabled && styles.sizeDisabled]}>
      <Text style={styles.sizeName}>{name}</Text>
      <TextInput
        value={value}
        editable={!disabled}
        keyboardType={decimal ? 'decimal-pad' : 'number-pad'}
        placeholder="0"
        placeholderTextColor={theme.gray400}
        onChangeText={onChangeText}
        onBlur={onBlur}
        style={styles.sizeInput}
        selectTextOnFocus
      />
    </View>
  )
}

/** Curva por destino: referencia (producto de la ficha o Stara), tallas y total del destino */
export const CurveCards = ({ curves, sizes, productOptions, staraOptions, staraMissing, errorsOf, onPick, onQuantity, onAddProduct }) => {
  const styles = useStyles(makeStyles)
  return (
    <>
      {curves.map((curve) => {
        const isStara = curve.location === 'STARA'
        const options = isStara ? staraOptions : productOptions
        const messages = errorsOf(curve.location)
        return (
          <View key={curve.location} style={styles.card}>
            <View style={styles.cardHead}>
              <Text style={styles.cardTitle}>{DESTINATION_LABELS[curve.location]}</Text>
            </View>
            {isStara && staraMissing ? (
              <>
                <Text style={styles.note}>Esta ficha no tiene producto Stara.</Text>
                {onAddProduct ? (
                  <Button variant="add" size="sm" icon="plus" title="Agregar producto" onPress={onAddProduct} style={styles.addRow} />
                ) : null}
              </>
            ) : (
              <SelectField
                icon="box"
                label="Referencia"
                options={options}
                value={curve.productId}
                onChange={(value) => onPick(curve.location, value)}
                placeholder="Seleccione..."
              />
            )}
            <View style={styles.grid}>
              {sizes.map((size) => (
                <SizeInput
                  key={size.id}
                  name={size.name}
                  disabled={!curve.productId}
                  value={curve.sizes[size.id].quantity ? String(curve.sizes[size.id].quantity) : ''}
                  onChangeText={(text) => onQuantity(curve.location, size.id, onlyDigits(text))}
                />
              ))}
            </View>
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>TOTAL</Text>
              <Text style={styles.totalValue}>{sumSizes(curve.sizes)}</Text>
            </View>
            <ErrorList messages={messages} />
          </View>
        )
      })}
    </>
  )
}

/** Totales de las curvas por talla (lo que pide cada destino sumado) */
export const CurveTotals = ({ curves, sizes }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  return (
    <View style={styles.chips}>
      {sizes.map((size) => (
        <View key={size.id} style={[styles.chip, { backgroundColor: theme.tertiaryBg }]}>
          <Text style={styles.chipName}>{size.name}</Text>
          <Text style={[styles.chipValue, { color: theme.blueAccent }]}>{sizeTotal(curves, size.id)}</Text>
        </View>
      ))}
    </View>
  )
}

/** Diferencia de cada talla entre lo producido en las agrupaciones y la curva pedida */
const DifferenceChips = ({ rows, curves, sizes }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const diff = differenceBySize(rows, curves, sizes)
  return (
    <View style={styles.chips}>
      {sizes.map((size) => {
        const value = diff[size.id]
        const tone =
          value === 0
            ? { bg: theme.successSoft, fg: theme.success, text: 'OK' }
            : value < 0
              ? { bg: theme.dangerSoft, fg: theme.danger, text: `Faltan ${Math.abs(value)}` }
              : { bg: theme.infoSoft, fg: theme.blue, text: `+${value}` }
        return (
          <View key={size.id} style={[styles.chip, { backgroundColor: tone.bg }]}>
            <Text style={styles.chipName}>{size.name}</Text>
            <Text style={[styles.chipValue, { color: tone.fg, fontSize: 11 }]}>{tone.text}</Text>
          </View>
        )
      })}
    </View>
  )
}

/** Agrupaciones de tela: filas de talla que suman lo que se va a cortar. Máximo cuatro, como la web */
export const GroupingCards = ({ rows, sizes, curves, limits, fabricLabel, colorLabel, errors, onQuantity, onAddRow, onRemoveRow }) => {
  const styles = useStyles(makeStyles)
  const produced = sizes.reduce((total, size) => total + sizeTotal(rows, size.id), 0)
  const expected = sizes.reduce((total, size) => total + sizeTotal(curves, size.id), 0)

  return (
    <>
      <Text style={styles.cardSub}>
        {`${fabricLabel || 'Sin tela'}${colorLabel ? ` · ${colorLabel}` : ''}`}
      </Text>

      {rows.map((row, index) => (
        <View key={row.id} style={styles.card}>
          <View style={styles.cardHead}>
            <Text style={styles.cardTitle}>{`Fila ${index + 1}`}</Text>
            {rows.length > 1 ? (
              <Button
                variant="light"
                title=""
                icon="trash-2"
                style={styles.inlineAction}
                onPress={() => onRemoveRow(row.id)}
              />
            ) : null}
          </View>
          <View style={styles.grid}>
            {sizes.map((size) => (
              <SizeInput
                key={size.id}
                name={size.name}
                disabled={limits[size.id] === 0}
                value={row.sizes[size.id].quantity ? String(row.sizes[size.id].quantity) : ''}
                onChangeText={(text) => onQuantity(index, size.id, onlyDigits(text))}
              />
            ))}
          </View>
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>TOTAL DE LA FILA</Text>
            <Text style={styles.totalValue}>{sumSizes(row.sizes)}</Text>
          </View>
        </View>
      ))}

      <Button
        variant="add"
        title="Agregar fila"
        icon="plus"
        disabled={rows.length >= MAX_GROUPS}
        onPress={onAddRow}
        style={styles.addRow}
      />

      <View style={styles.totalRow}>
        <Text style={styles.totalLabel}>PRODUCIDO / ESPERADO</Text>
        <Text style={styles.totalValue}>{`${produced} / ${expected}`}</Text>
      </View>
      <View style={{ marginTop: 10 }}>
        <Text style={styles.totalLabel}>DIFERENCIA POR TALLA</Text>
        <View style={{ height: 8 }} />
        <DifferenceChips rows={rows} curves={curves} sizes={sizes} />
      </View>
      <ErrorList messages={errors} />
    </>
  )
}

/** Largo de cada cantidad de la curva: una tarjeta por grupo, con las tallas que lo forman */
export const LengthCards = ({ lengths, errorsOf, onLarge }) => {
  const styles = useStyles(makeStyles)
  if (!lengths.length) {
    return <Text style={styles.note}>Captura cantidades en las agrupaciones para definir los largos.</Text>
  }
  return lengths.map((item, index) => (
    <View key={item.quantity} style={styles.card}>
      <View style={styles.cardHead}>
        <Text style={styles.cardTitle}>{`Cantidad ${item.quantity}`}</Text>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{`${item.sizes.length} ${item.sizes.length === 1 ? 'talla' : 'tallas'}`}</Text>
        </View>
      </View>
      <Text style={styles.sizesText}>{[...item.sizes].sort((a, b) => Number(a) - Number(b)).join(', ')}</Text>
      <SizeInput
        name="Largo"
        decimal
        value={String(item.large ?? '')}
        onChangeText={(text) => {
          const valid = decimalText(text)
          if (valid !== null) onLarge(item.quantity, valid)
        }}
        onBlur={() => {
          if (item.large === '') onLarge(item.quantity, '0')
        }}
      />
      <ErrorList messages={errorsOf(index)} />
    </View>
  ))
}

/** Metros reales, promedio y cm² (las tres tarjetas de la web). El cm² se marca en rojo por encima del tope */
export const KpiTiles = ({ kpis }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const tone = kpis.excess ? { bg: theme.dangerSoft, fg: theme.danger } : { bg: theme.successSoft, fg: theme.success }
  return (
    <View style={styles.kpis}>
      <View style={styles.kpi}>
        <Text style={styles.kpiLabel}>METROS REALES</Text>
        <Text style={styles.kpiValue}>{`${kpis.meters} m`}</Text>
      </View>
      <View style={styles.kpi}>
        <Text style={styles.kpiLabel}>PROMEDIO</Text>
        <Text style={styles.kpiValue}>{kpis.average}</Text>
      </View>
      <View style={[styles.kpi, { backgroundColor: tone.bg }]}>
        <Text style={[styles.kpiLabel, { color: tone.fg }]}>CANTIDAD CM²</Text>
        <Text style={[styles.kpiValue, { color: tone.fg }]}>{`${kpis.cm2} cm²`}</Text>
      </View>
    </View>
  )
}
