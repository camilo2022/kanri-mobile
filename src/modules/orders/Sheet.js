import { useEffect } from 'react'
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import FormScreen, { FormScroll, useFormKeyboard } from '../../components/FormScreen'
import useKeyboard from '../../hooks/useKeyboard'
import { useStyles } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { navInsetOf, radius } from '../../theme/layout'

/** Hoja desde abajo con campos (como la de iniciar o finalizar una visita): los botones quedan siempre a la vista. */
const makeStyles = (t) => ({
  backdrop: { flex: 1, backgroundColor: t.overlay, justifyContent: 'flex-end' },
  sheet: { backgroundColor: t.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingTop: 10, paddingHorizontal: 20, maxHeight: '92%' },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: t.gray300, marginBottom: 12 },
  title: { fontFamily: font.montserratBold, fontSize: 18, color: t.textEmphasis },
  text: { fontFamily: font.inter, fontSize: 14, lineHeight: 21, color: t.textMuted, marginTop: 4 },
  scroll: { flexGrow: 0, flexShrink: 1, marginTop: 14 },
  buttons: { flexDirection: 'row', gap: 12, paddingTop: 12 },
})

// Le dice al formulario cuánto ocupan los botones, para que el campo enfocado quede por encima de ellos
const SheetButtons = ({ children }) => {
  const styles = useStyles(makeStyles)
  const { registerFooter, setFooterBase } = useFormKeyboard()
  useEffect(() => registerFooter(), [registerFooter])
  return (
    <View style={styles.buttons} onLayout={(event) => setFooterBase(Math.round(event.nativeEvent.layout.height))}>
      {children}
    </View>
  )
}

const Sheet = ({ title, text, onClose, buttons, children }) => {
  const styles = useStyles(makeStyles)
  const insets = useSafeAreaInsets()
  const keyboard = useKeyboard()
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <FormScreen sheet contentStyle={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Cerrar" />
        <View style={[styles.sheet, { paddingBottom: keyboard.open ? 12 : navInsetOf(insets) + 12 }]}>
          <View style={styles.grabber} />
          <Text style={styles.title}>{title}</Text>
          {text ? <Text style={styles.text}>{text}</Text> : null}
          <FormScroll style={styles.scroll}>{children}</FormScroll>
          <SheetButtons>{buttons}</SheetButtons>
        </View>
      </FormScreen>
    </Modal>
  )
}

export default Sheet
