import { FlatList, Modal, Pressable, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Feather from '@expo/vector-icons/Feather'
import { useStyles, useTheme } from '../theme/ThemeContext'
import { font } from '../theme/fonts'
import { navInsetOf, radius } from '../theme/layout'
import Button from './Button'

/**
 * Hoja desde abajo para escoger una opción que hace falta antes de guardar (la subzona de una ciudad o de una zona). Se ve
 * como la lista de `SelectField`; cerrarla sin escoger es cancelar.
 *
 * @param {string} title
 * @param {string} [text] - Qué se va a guardar al escoger
 * @param {Array<{ value, label }>} options
 * @param {any} [value] - Opción que ya tiene
 * @param {string} [empty] - Texto cuando no hay opciones
 * @param {Function} onPick - (valor) => void
 * @param {Function} onClose
 */
const makeStyles = (t) => ({
  backdrop: { flex: 1, backgroundColor: t.overlay, justifyContent: 'flex-end' },
  sheet: { backgroundColor: t.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, maxHeight: '75%', paddingTop: 10 },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: t.gray300, marginBottom: 12 },
  title: { fontFamily: font.montserratBold, fontSize: 17, color: t.textEmphasis, paddingHorizontal: 20 },
  text: { fontFamily: font.inter, fontSize: 13, lineHeight: 19, color: t.textMuted, paddingHorizontal: 20, marginTop: 4 },
  list: { flexGrow: 0, flexShrink: 1, marginTop: 12 },
  option: { minHeight: 52, paddingVertical: 14, paddingHorizontal: 20, borderTopWidth: 1, borderTopColor: t.border, flexDirection: 'row', alignItems: 'center', gap: 8 },
  optionOn: { backgroundColor: t.blue, borderTopColor: t.blue },
  optionText: { flex: 1, fontFamily: font.montserrat, fontSize: 14, color: t.text },
  optionTextOn: { color: t.onBrand, fontFamily: font.montserratSemi },
  empty: { fontFamily: font.inter, fontSize: 13, lineHeight: 19, color: t.textMuted, padding: 20, textAlign: 'center' },
  footer: { paddingHorizontal: 16, paddingTop: 10, borderTopWidth: 1, borderTopColor: t.border },
})

const PickerSheet = ({ title, text, options, value, empty = 'Sin opciones', onPick, onClose }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const insets = useSafeAreaInsets()
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={[styles.sheet, { paddingBottom: navInsetOf(insets) + 12 }]}>
          <View style={styles.grabber} />
          <Text style={styles.title}>{title}</Text>
          {text ? <Text style={styles.text}>{text}</Text> : null}
          <FlatList
            style={styles.list}
            data={options}
            keyExtractor={(option) => String(option.value)}
            ListEmptyComponent={<Text style={styles.empty}>{empty}</Text>}
            renderItem={({ item }) => {
              const active = item.value === value
              return (
                <Pressable style={[styles.option, active && styles.optionOn]} onPress={() => onPick(item.value)} accessibilityRole="button">
                  <Text style={[styles.optionText, active && styles.optionTextOn]}>{item.label}</Text>
                  {active ? <Feather name="check" size={16} color={theme.onBrand} /> : null}
                </Pressable>
              )
            }}
          />
          <View style={styles.footer}>
            <Button variant="danger" title="Cancelar" onPress={onClose} />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  )
}

export default PickerSheet
