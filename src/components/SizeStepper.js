import { Pressable, TextInput, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useStyles, useTheme } from '../theme/ThemeContext'
import { font } from '../theme/fonts'
import { radius, size } from '../theme/layout'
import { digits } from '../utils/numberText'

/**
 * Cantidad de una talla dentro de una celda de `SizeTable` (`cell`): más arriba, el número que también se escribe y menos
 * abajo. La celda debe tener `STEPPER_WIDTH` de ancho.
 *
 * @param {string} label - Talla, para los lectores de pantalla
 * @param {number} value
 * @param {Function} onChange - (número) => void
 * @param {number} [max] - Hasta dónde sube el botón de más y lo que se escriba
 * @param {boolean} [invalid]
 */
export const STEPPER_WIDTH = 62
const LIMIT = 100000 // el máximo que acepta el backend

const makeStyles = (t) => ({
  box: { alignSelf: 'stretch', gap: 4 },
  button: { height: size.touch, borderRadius: radius.xs, alignItems: 'center', justifyContent: 'center', backgroundColor: t.infoSoft },
  off: { opacity: 0.35 },
  input: { height: size.touch, padding: 0, borderRadius: radius.xs, borderWidth: 1.5, borderColor: t.borderStrong, backgroundColor: t.surface, textAlign: 'center', fontFamily: font.montserratBold, fontSize: 16, color: t.textEmphasis },
  invalid: { borderColor: t.danger, color: t.dangerDark },
})

const SizeStepper = ({ label, value, onChange, max = LIMIT, invalid = false, disabled = false }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const more = disabled || value >= max
  const less = disabled || value <= 0
  return (
    <View style={styles.box}>
      <Pressable style={[styles.button, more && styles.off]} disabled={more} onPress={() => onChange(value + 1)} accessibilityRole="button" accessibilityLabel={`Sumar una unidad de ${label}`}>
        <Feather name="plus" size={20} color={theme.navyText} />
      </Pressable>
      <TextInput
        style={[styles.input, invalid && styles.invalid]}
        value={String(value)}
        onChangeText={(text) => onChange(Math.min(Number(digits(text)), Math.max(max, 0)))}
        keyboardType="number-pad"
        selectTextOnFocus
        editable={!disabled}
        maxLength={6}
        accessibilityLabel={`Unidades de ${label}`}
      />
      <Pressable style={[styles.button, less && styles.off]} disabled={less} onPress={() => onChange(value - 1)} accessibilityRole="button" accessibilityLabel={`Quitar una unidad de ${label}`}>
        <Feather name="minus" size={20} color={theme.navyText} />
      </Pressable>
    </View>
  )
}

export default SizeStepper
