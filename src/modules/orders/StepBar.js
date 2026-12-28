import { Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import PressableScale from '../../components/PressableScale'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'

/** Pasos del pedido: se puede volver a cualquiera y avanzar hasta el primero que falte por llenar. */
const makeStyles = (t) => ({
  row: { flexDirection: 'row', gap: 6 },
  step: { flex: 1, alignItems: 'center', gap: 4, minHeight: 50, justifyContent: 'center' },
  circle: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: t.gray200 },
  on: { backgroundColor: t.blue },
  done: { backgroundColor: t.success },
  number: { fontFamily: font.montserratBold, fontSize: 13, color: t.gray600 },
  numberOn: { color: t.onBrand },
  label: { fontFamily: font.poppins, fontSize: 11, color: t.textMuted },
  labelOn: { fontFamily: font.poppinsSemi, color: t.textEmphasis },
})

const StepBar = ({ steps, current, reach, onPick }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  return (
    <View style={styles.row}>
      {steps.map((label, index) => {
        const active = index === current
        const done = !active && index < reach
        return (
          <PressableScale key={label} style={styles.step} disabled={index > reach} onPress={() => onPick(index)} accessibilityRole="tab" accessibilityState={{ selected: active, disabled: index > reach }} accessibilityLabel={`Paso ${index + 1}: ${label}`}>
            <View style={[styles.circle, done && styles.done, active && styles.on]}>
              {done ? <Feather name="check" size={15} color={theme.onBrand} /> : <Text style={[styles.number, active && styles.numberOn]}>{index + 1}</Text>}
            </View>
            <Text style={[styles.label, active && styles.labelOn]} numberOfLines={1}>
              {label}
            </Text>
          </PressableScale>
        )
      })}
    </View>
  )
}

export default StepBar
