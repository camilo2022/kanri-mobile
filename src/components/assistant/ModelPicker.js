import { useState } from 'react'
import { Modal, Pressable, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Feather from '@expo/vector-icons/Feather'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { radius, navInsetOf } from '../../theme/layout'
import PressableScale from '../PressableScale'
import { MODEL_OPTIONS } from './assistant.config'

/** Selector de modelo (Sonnet o Haiku): píldora con el nombre y una hoja desde abajo para cambiarlo. */
const makeStyles = (t) => ({
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 38, paddingHorizontal: 14, borderRadius: radius.chip, borderWidth: 1, borderColor: t.border, backgroundColor: t.surface },
  pillText: { fontFamily: font.poppinsSemi, fontSize: 13, color: t.text },
  backdrop: { flex: 1, backgroundColor: t.overlay, justifyContent: 'flex-end' },
  sheet: { backgroundColor: t.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingTop: 10, paddingHorizontal: 16 },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: t.gray300, marginBottom: 14 },
  title: { fontFamily: font.montserratBold, fontSize: 17, color: t.textEmphasis, marginBottom: 8 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 12, borderRadius: radius.card, minHeight: 60 },
  itemOn: { backgroundColor: t.tints.blue.bg },
  itemText: { flex: 1 },
  itemLabel: { fontFamily: font.poppinsSemi, fontSize: 15, color: t.text },
  itemDesc: { fontFamily: font.inter, fontSize: 12.5, color: t.textMuted, marginTop: 2 },
})

const ModelPicker = ({ model, onChange, disabled }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const insets = useSafeAreaInsets()
  const [open, setOpen] = useState(false)
  const current = MODEL_OPTIONS.find((option) => option.id === model) ?? MODEL_OPTIONS[0]
  return (
    <>
      <PressableScale scaleTo={0.97} style={[styles.pill, disabled && { opacity: 0.5 }]} disabled={disabled} onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={`Modelo ${current.label}`}>
        <Feather name="zap" size={14} color={theme.blue} />
        <Text style={styles.pillText}>{current.label}</Text>
        <Feather name="chevron-down" size={14} color={theme.gray500} />
      </PressableScale>
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)} statusBarTranslucent>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <Pressable style={[styles.sheet, { paddingBottom: navInsetOf(insets) + 16 }]}>
            <View style={styles.grabber} />
            <Text style={styles.title}>Modelo de Blessi</Text>
            {MODEL_OPTIONS.map((option) => {
              const on = option.id === current.id
              return (
                <PressableScale
                  key={option.id}
                  scaleTo={0.98}
                  style={[styles.item, on && styles.itemOn]}
                  onPress={() => {
                    onChange(option.id)
                    setOpen(false)
                  }}
                  accessibilityRole="button"
                >
                  <View style={styles.itemText}>
                    <Text style={styles.itemLabel}>{option.label}</Text>
                    <Text style={styles.itemDesc}>{option.description}</Text>
                  </View>
                  {on ? <Feather name="check" size={20} color={theme.blue} /> : null}
                </PressableScale>
              )
            })}
          </Pressable>
        </Pressable>
      </Modal>
    </>
  )
}

export default ModelPicker
