import { useState } from 'react'
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, navInsetOf } from '../../theme/layout'
import Button from '../../components/Button'
import { availableToContribute, maxContribution } from './transferModel'
import FormScreen, { FormScroll } from '../../components/FormScreen'
import useKeyboard from '../../hooks/useKeyboard'

/**
 * "Distribuir unidades" (como el modal de la web): una talla necesita unidades que no tiene y las toma de otras tallas.
 * Solo se puede guardar cuando lo aportado cubre exactamente la falta. Cada aporte se limita a lo que la talla
 * todavía puede dar (remanente más lo que ya aportaba a esta talla).
 *
 * Se monta solo al abrirla (la pantalla le pone una `key`), así arranca con lo que ya estaba guardado.
 */
const makeStyles = (t) => ({
  backdrop: { flex: 1, backgroundColor: t.overlay, justifyContent: 'flex-end' },
  sheet: { backgroundColor: t.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 10, paddingHorizontal: 20, maxHeight: '90%' },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: t.gray300, marginBottom: 12 },
  title: { fontFamily: font.montserratBold, fontSize: 18, color: t.textEmphasis },
  body: { fontFamily: font.inter, fontSize: 14, lineHeight: 21, color: t.gray600, marginTop: 6 },
  warn: { marginTop: 12, borderRadius: 12, backgroundColor: t.warningSoft, padding: 12 },
  warnText: { fontFamily: font.interSemi, fontSize: 13, color: t.warningDark },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderTopWidth: 1, borderTopColor: t.border },
  rowBody: { flex: 1 },
  rowName: { fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
  rowHint: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: 2 },
  input: {
    width: 84,
    height: 46,
    borderWidth: 1,
    borderColor: t.border,
    borderRadius: 12,
    textAlign: 'center',
    fontFamily: font.montserratBold,
    fontSize: 16,
    color: t.textEmphasis,
    backgroundColor: t.surface,
  },
  summary: { ...cardShadow, marginTop: 12, borderRadius: 12, backgroundColor: t.tertiaryBg, padding: 12, gap: 4 },
  summaryText: { fontFamily: font.interSemi, fontSize: 13, color: t.gray700 },
  buttons: { flexDirection: 'row', gap: 12, marginTop: 16, paddingBottom: 4 },
  button: { flex: 1 },
})

const TransferDistributionSheet = ({ target, shortage, sizes, remaining, distribution, onSave, onClose }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const insets = useSafeAreaInsets()
  const keyboard = useKeyboard()

  // Aportes escritos por talla que da (números). Arranca con lo ya guardado para esta talla.
  const [draft, setDraft] = useState(() => ({ ...(distribution[target.id] || {}) }))

  const others = sizes.filter((size) => String(size.id) !== String(target.id))
  const draftTotal = Object.values(draft).reduce((total, quantity) => total + Number(quantity || 0), 0)
  const pending = Math.max(0, shortage - draftTotal)

  const change = (source, text) => {
    if (text !== '' && !/^\d+$/.test(text)) return
    const numeric = text === '' ? 0 : Number(text)
    const limit = maxContribution({
      remaining,
      distribution,
      target: target.id,
      source: source.id,
      shortage,
      draft,
    })
    setDraft((current) => ({ ...current, [source.id]: Math.min(numeric, limit) }))
  }

  const save = () => {
    // Solo se guardan los aportes mayores a cero
    const clean = Object.fromEntries(Object.entries(draft).filter(([, quantity]) => Number(quantity || 0) > 0))
    onSave(clean)
  }

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <FormScreen sheet contentStyle={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[styles.sheet, { paddingBottom: keyboard.open ? 12 : navInsetOf(insets) + 12 }]}>
          <View style={styles.grabber} />
          <FormScroll keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <Text style={styles.title}>Distribuir unidades</Text>
            <Text style={styles.body}>
              La talla <Text style={{ fontFamily: font.interSemi, color: theme.gray900 }}>{target.name}</Text> necesita{' '}
              {shortage} {shortage === 1 ? 'unidad' : 'unidades'} que no tiene. Elige de qué otras tallas se toman.
            </Text>

            <View style={styles.warn}>
              <Text style={styles.warnText}>
                Faltan {pending} de {shortage} por cubrir
              </Text>
            </View>

            {others.map((size) => {
              const canGive = availableToContribute(remaining, distribution, target.id, size.id)
              const limit = maxContribution({ remaining, distribution, target: target.id, source: size.id, shortage, draft })
              return (
                <View key={size.id} style={styles.row}>
                  <View style={styles.rowBody}>
                    <Text style={styles.rowName}>{size.name}</Text>
                    <Text style={styles.rowHint}>
                      Puede aportar hasta {limit} (tiene {canGive} disponibles para esta talla)
                    </Text>
                  </View>
                  <TextInput
                    style={styles.input}
                    value={draft[size.id] ? String(draft[size.id]) : ''}
                    onChangeText={(text) => change(size, text)}
                    keyboardType="number-pad"
                    editable={limit > 0 || Number(draft[size.id] || 0) > 0}
                    selectTextOnFocus
                    accessibilityLabel={`Aporte de la talla ${size.name}`}
                  />
                </View>
              )
            })}

            <View style={styles.summary}>
              <Text style={styles.summaryText}>Aportado: {draftTotal}</Text>
              <Text style={styles.summaryText}>Falta por cubrir: {pending}</Text>
            </View>

            <View style={styles.buttons}>
              <Button title="Cancelar" variant="light" style={styles.button} onPress={onClose} />
              <Button title="Guardar" variant="save" style={styles.button} disabled={draftTotal !== shortage} onPress={save} />
            </View>
          </FormScroll>
        </View>
      </FormScreen>
    </Modal>
  )
}

export default TransferDistributionSheet
