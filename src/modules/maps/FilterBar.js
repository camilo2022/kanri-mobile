import { useState } from 'react'
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Feather from '@expo/vector-icons/Feather'
import Button from '../../components/Button'
import FormScreen, { FormScroll } from '../../components/FormScreen'
import PressableScale from '../../components/PressableScale'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { navInsetOf, radius, size } from '../../theme/layout'

/**
 * Fila sobre el mapa: a la izquierda el buscador o el resumen de lo filtrado, y a la derecha el botón que abre los filtros en
 * una hoja. Los cambios se aplican con "Ver en el mapa", no uno por uno: así el mapa consulta una sola vez.
 *
 * @param {Object} value - Filtros aplicados
 * @param {Function} onApply - (filtros) => void
 * @param {Object} initial - Filtros a los que vuelve "Restablecer"
 * @param {number} active - Cuántos filtros hay puestos (número sobre el botón)
 * @param {string} [summary] - Resumen de lo aplicado; tocarlo también abre la hoja
 * @param {React.ReactNode} [search] - Buscador, en vez del resumen
 * @param {Function} fields - (borrador, cambiar) => campos de la hoja
 * @param {Function} [invalid] - (borrador) => motivo por el que no se puede aplicar, o null
 */
const makeStyles = (t) => ({
  row: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  summary: { flex: 1, minHeight: size.input, justifyContent: 'center', borderRadius: radius.button, borderWidth: 1.5, borderColor: t.border, backgroundColor: t.surface, paddingHorizontal: 14, paddingVertical: 6 },
  summaryText: { fontFamily: font.interSemi, fontSize: 13, lineHeight: 18, color: t.textEmphasis },
  button: { width: size.input, height: size.input, borderRadius: radius.button, borderWidth: 1.5, borderColor: t.border, backgroundColor: t.surface, alignItems: 'center', justifyContent: 'center' },
  buttonOn: { borderColor: t.focus },
  badge: { position: 'absolute', top: -6, right: -6, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center', backgroundColor: t.navy },
  badgeText: { fontFamily: font.interBold, fontSize: 11, color: t.onBrand },
  backdrop: { flex: 1, backgroundColor: t.overlay, justifyContent: 'flex-end' },
  sheet: { backgroundColor: t.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingTop: 10, paddingHorizontal: 20, maxHeight: '90%' },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: t.gray300, marginBottom: 12 },
  title: { fontFamily: font.montserratBold, fontSize: 18, color: t.textEmphasis, marginBottom: 14 },
  error: { fontFamily: font.inter, fontSize: 13, color: t.danger, marginBottom: 10 },
  buttons: { flexDirection: 'row', gap: 12, marginTop: 4 },
})

const FilterSheet = ({ value, initial, onApply, onClose, fields, invalid }) => {
  const styles = useStyles(makeStyles)
  const insets = useSafeAreaInsets()
  const [draft, setDraft] = useState(value)
  const reason = invalid?.(draft) ?? null

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <FormScreen sheet contentStyle={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Cerrar filtros" />
        <View style={[styles.sheet, { paddingBottom: navInsetOf(insets) + 14 }]}>
          <View style={styles.grabber} />
          <Text style={styles.title}>Filtros del mapa</Text>
          <FormScroll style={{ flexGrow: 0 }}>{fields(draft, (patch) => setDraft((current) => ({ ...current, ...patch })))}</FormScroll>
          {reason ? <Text style={styles.error}>{reason}</Text> : null}
          <View style={styles.buttons}>
            <Button variant="light" title="Restablecer" style={{ flex: 1 }} onPress={() => setDraft(initial)} />
            <Button
              variant="save"
              icon="map"
              title="Ver en el mapa"
              style={{ flex: 1.4 }}
              disabled={!!reason}
              onPress={() => {
                onApply(draft)
                onClose()
              }}
            />
          </View>
        </View>
      </FormScreen>
    </Modal>
  )
}

const FilterBar = ({ open, onOpen, onClose, value, initial, onApply, active, summary, search, fields, invalid }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  return (
    <View style={styles.row}>
      {search ? (
        <View style={{ flex: 1 }}>{search}</View>
      ) : (
        <PressableScale scaleTo={0.985} style={styles.summary} onPress={onOpen} accessibilityRole="button" accessibilityHint="Abre los filtros">
          <Text style={styles.summaryText} numberOfLines={2}>
            {summary}
          </Text>
        </PressableScale>
      )}
      <PressableScale scaleTo={0.92} style={[styles.button, active > 0 && styles.buttonOn]} onPress={onOpen} accessibilityRole="button" accessibilityLabel={active ? `Filtros, ${active} ${active === 1 ? 'puesto' : 'puestos'}` : 'Filtros'}>
        <Feather name="sliders" size={20} color={active ? theme.focus : theme.gray600} />
        {active ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{active}</Text>
          </View>
        ) : null}
      </PressableScale>
      {open ? <FilterSheet value={value} initial={initial} onApply={onApply} onClose={onClose} fields={fields} invalid={invalid} /> : null}
    </View>
  )
}

export default FilterBar
