import { Pressable, Text, TextInput, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { DESTINATION_LABELS, DESTINATIONS } from '../productionOrders/productionOrderModel'
import { curveSum, onlyDigits, requestedPerSize } from './transformationModel'

/**
 * Curva de la transformación (TransformationReassignmentCurve.js de la web). La curva nueva por destino (Nacional,
 * Medellín, Stara) con su total y los totales por talla. Como la web: la curva se escribe libre o se trae con
 * "Reasignar Lote" (de la orden de origen o de otras referencias); cuando viene de una reasignación las cantidades
 * quedan bloqueadas y se cambian desde "Editar Reasignación" (`action`).
 *
 * La web muestra tablas anchas; aquí cada talla es una casilla dentro de una tarjeta, sin desplazamiento horizontal.
 */
const makeStyles = (t) => ({
  block: { marginBottom: 14 },
  headRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 10 },
  badge: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 },
  badgeText: { fontFamily: font.poppinsSemi, fontSize: 12 },
  card: { borderRadius: 14, borderWidth: 1, borderColor: t.border, backgroundColor: t.surface, padding: 12, marginBottom: 10 },
  cardError: { borderColor: t.danger },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  cardTitle: { flex: 1, fontFamily: font.montserratBold, fontSize: 14, color: t.textEmphasis },
  cardTotal: { fontFamily: font.interSemi, fontSize: 12, color: t.gray600 },
  check: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36 },
  checkText: { fontFamily: font.inter, fontSize: 13, color: t.gray700 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  size: {
    width: '31%',
    flexGrow: 1,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: t.border,
    backgroundColor: t.tertiaryBg,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  sizeDisabled: { opacity: 0.45 },
  sizeName: { fontFamily: font.interSemi, fontSize: 11, color: t.textMuted },
  sizeInput: { fontFamily: font.montserratBold, fontSize: 16, color: t.textEmphasis, paddingVertical: 2, padding: 0 },
  totals: { borderRadius: 14, backgroundColor: t.surfaceAlt, padding: 12, marginBottom: 10 },
  totalsTitle: { fontFamily: font.interBold, fontSize: 11, letterSpacing: 0.6, color: t.gray500, marginBottom: 6 },
  totalsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 3 },
  totalsLabel: { fontFamily: font.interSemi, fontSize: 12, color: t.gray600 },
  totalsValue: { fontFamily: font.montserratBold, fontSize: 14, color: t.textEmphasis },
  totalsGrand: { fontFamily: font.montserratBold, fontSize: 15, color: t.primary },
  hint: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginBottom: 8, lineHeight: 17 },
  message: { fontFamily: font.inter, fontSize: 12, color: t.danger, marginTop: 4 },
})

const sumValues = (map) => Object.values(map ?? {}).reduce((total, value) => total + Number(value || 0), 0)

// Una talla del destino: casilla numérica de cantidad libre
const SizeCell = ({ name, value, disabled, onChange }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  return (
    <View style={[styles.size, disabled && styles.sizeDisabled]}>
      <Text style={styles.sizeName}>{name}</Text>
      <TextInput
        value={value ? String(value) : ''}
        editable={!disabled}
        keyboardType="number-pad"
        placeholder="0"
        maxLength={7}
        onChangeText={(text) => {
          const digits = onlyDigits(text)
          onChange(digits === '' ? 0 : Number(digits))
        }}
        style={styles.sizeInput}
        placeholderTextColor={theme.gray400}
      />
    </View>
  )
}

// Fila de totales por talla (TOTALES de la web) con el total general
const TotalsCard = ({ title, sizes, values, grand }) => {
  const styles = useStyles(makeStyles)
  return (
    <View style={styles.totals}>
      <Text style={styles.totalsTitle}>{title}</Text>
      {sizes.map((size) => (
        <View key={size.id} style={styles.totalsRow}>
          <Text style={styles.totalsLabel}>{size.name}</Text>
          <Text style={styles.totalsValue}>{values[size.id] ?? 0}</Text>
        </View>
      ))}
      <View style={styles.totalsRow}>
        <Text style={styles.totalsLabel}>Total</Text>
        <Text style={styles.totalsGrand}>{grand}</Text>
      </View>
    </View>
  )
}

/**
 * @param {Array} destinationSizes - tallas de la marca de la referencia nueva
 * @param {Object} curves - { NACIONAL: { [talla]: n }, … }
 * @param {boolean} quantitiesLocked - la curva viene de una reasignación (casillas bloqueadas, como la web)
 * @param {ReactNode} action - botón "Reasignar Lote" / "Editar Reasignación"
 */
const TransformationCurveSection = ({
  destinationSizes,
  curves,
  onQuantity,
  quantitiesLocked = false,
  action,
  included,
  canInclude,
  onToggleInclude,
  renderDestinationExtra,
  destinationErrors,
  generalErrors,
}) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const requestedDestination = requestedPerSize(curves, destinationSizes)
  const hasDestination = destinationSizes.length > 0

  return (
    <View style={styles.block}>
      <View style={styles.headRow}>
        <View style={[styles.badge, { backgroundColor: theme.successSoft }]}>
          <Feather name="arrow-down-right" size={13} color={theme.successDark} />
          <Text style={[styles.badgeText, { color: theme.successDark }]}>ESPECIFICACIONES DE CURVA</Text>
        </View>
        {action}
      </View>
      <Text style={styles.hint}>Reasigne la curva del lote elegido o de otras referencias, o ingrese una curva propia.</Text>
      {quantitiesLocked ? (
        <Text style={styles.hint}>La curva viene de la reasignación: para cambiar las cantidades usa «Editar Reasignación».</Text>
      ) : null}
      {!hasDestination ? (
        <Text style={styles.hint}>Escribe un código de referencia con marca detectada para cargar las tallas.</Text>
      ) : (
        <>
          {DESTINATIONS.map((code) => {
            const messages = destinationErrors?.[code] ?? []
            return (
              <View key={code} style={[styles.card, messages.length > 0 && styles.cardError]}>
                <View style={styles.cardHead}>
                  <Text style={styles.cardTitle}>{DESTINATION_LABELS[code]}</Text>
                  <Text style={styles.cardTotal}>Total {curveSum(curves?.[code])} u.</Text>
                </View>
                {renderDestinationExtra ? renderDestinationExtra(code) : null}
                <Pressable style={styles.check} disabled={!canInclude?.(code)} onPress={() => onToggleInclude?.(code)} hitSlop={8}>
                  <Feather
                    name={included?.[code] ? 'check-square' : 'square'}
                    size={18}
                    color={canInclude?.(code) ? (included?.[code] ? theme.navy : theme.gray500) : theme.gray400}
                  />
                  <Text style={[styles.checkText, !canInclude?.(code) && styles.sizeDisabled]}>Incluir en la nueva orden</Text>
                </Pressable>
                <View style={styles.grid}>
                  {destinationSizes.map((size) => (
                    <SizeCell
                      key={size.id}
                      name={size.name}
                      value={curves?.[code]?.[size.id] ?? 0}
                      disabled={!included?.[code] || quantitiesLocked}
                      onChange={(value) => onQuantity(code, size.id, value)}
                    />
                  ))}
                </View>
                {messages.map((message, index) => (
                  <Text key={index} style={styles.message}>
                    {message}
                  </Text>
                ))}
              </View>
            )
          })}
          <TotalsCard title="TOTALES DE LA CURVA NUEVA" sizes={destinationSizes} values={requestedDestination} grand={sumValues(requestedDestination)} />
        </>
      )}
      {(generalErrors ?? []).map((message, index) => (
        <Text key={index} style={styles.message}>
          {message}
        </Text>
      ))}
    </View>
  )
}

export default TransformationCurveSection
