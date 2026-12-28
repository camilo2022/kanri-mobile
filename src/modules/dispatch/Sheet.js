import { Modal, Pressable, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Feather from '@expo/vector-icons/Feather'
import Button from '../../components/Button'
import FormScreen, { FormScroll } from '../../components/FormScreen'
import useKeyboard from '../../hooks/useKeyboard'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { navInsetOf, radius } from '../../theme/layout'

/**
 * Hoja desde abajo con campos y un botón principal; el teclado no la tapa.
 *
 * @param {string} title
 * @param {string} [text]
 * @param {string|null} [alert] - Error que no es de ningún campo
 * @param {{ title, icon, onPress, disabled }} [action] - Botón principal
 * @param {boolean} [busy] - Mientras guarda no se puede cerrar
 * @param {Function} onClose
 */
const makeStyles = (t) => ({
  backdrop: { flex: 1, backgroundColor: t.overlay, justifyContent: 'flex-end' },
  sheet: { backgroundColor: t.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingTop: 10, paddingHorizontal: 20, maxHeight: '90%' },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: t.gray300, marginBottom: 12 },
  title: { fontFamily: font.montserratBold, fontSize: 18, color: t.textEmphasis },
  text: { fontFamily: font.inter, fontSize: 14, lineHeight: 21, color: t.textMuted, marginTop: 4 },
  body: { marginTop: 16 },
  alert: { flexDirection: 'row', gap: 10, backgroundColor: t.dangerSoft, borderRadius: radius.input, padding: 12, marginBottom: 12 },
  alertText: { flex: 1, fontFamily: font.inter, fontSize: 13, lineHeight: 19, color: t.dangerDark },
  buttons: { flexDirection: 'row', gap: 12, marginTop: 4, paddingBottom: 4 },
})

export const Alert = ({ children }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  return (
    <View style={styles.alert} accessibilityRole="alert">
      <Feather name="alert-circle" size={18} color={theme.dangerDark} />
      <Text style={styles.alertText}>{children}</Text>
    </View>
  )
}

const Sheet = ({ title, text, alert, action, busy = false, onClose, children }) => {
  const styles = useStyles(makeStyles)
  const insets = useSafeAreaInsets()
  const keyboard = useKeyboard()
  const close = () => {
    if (!busy) onClose()
  }
  return (
    <Modal visible transparent animationType="slide" onRequestClose={close} statusBarTranslucent>
      <FormScreen sheet contentStyle={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="Cerrar" />
        <View style={[styles.sheet, { paddingBottom: keyboard.open ? 12 : navInsetOf(insets) + 12 }]}>
          <View style={styles.grabber} />
          <FormScroll>
            <Text style={styles.title}>{title}</Text>
            {text ? <Text style={styles.text}>{text}</Text> : null}
            <View style={styles.body}>{children}</View>
            {alert ? <Alert>{alert}</Alert> : null}
            <View style={styles.buttons}>
              <Button title="Cerrar" variant="light" style={{ flex: 1 }} onPress={close} disabled={busy} />
              {action ? <Button title={action.title} icon={action.icon} variant="save" style={{ flex: 2 }} loading={busy} disabled={action.disabled} onPress={action.onPress} /> : null}
            </View>
          </FormScroll>
        </View>
      </FormScreen>
    </Modal>
  )
}

export default Sheet
