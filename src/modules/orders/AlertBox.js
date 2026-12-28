import { Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { radius } from '../../theme/layout'

/** Motivo por el que no se pudo guardar, cuando no es de un campo de la pantalla. */
const makeStyles = (t) => ({
  box: { flexDirection: 'row', gap: 10, backgroundColor: t.dangerSoft, borderRadius: radius.input, padding: 12 },
  text: { flex: 1, fontFamily: font.inter, fontSize: 13, lineHeight: 19, color: t.dangerDark },
})

const AlertBox = ({ message, style }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  if (!message) return null
  return (
    <View style={[styles.box, style]} accessibilityRole="alert">
      <Feather name="alert-circle" size={18} color={theme.dangerDark} />
      <Text style={styles.text}>{message}</Text>
    </View>
  )
}

export default AlertBox
