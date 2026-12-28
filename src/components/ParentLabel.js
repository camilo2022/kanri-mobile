import { Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useStyles, useTheme } from '../theme/ThemeContext'
import { font } from '../theme/fonts'
import { radius } from '../theme/layout'

/** Franja azul con el registro padre ("Zona: NORTE") que llevan las listas y los formularios de un sub-registro. */
const makeStyles = (t) => ({
  parent: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: t.tints.blue.bg, borderRadius: radius.input, padding: 12 },
  text: { flex: 1, fontFamily: font.poppinsSemi, fontSize: 13, color: t.tints.blue.fg },
})

const ParentLabel = ({ label, style }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  return (
    <View style={[styles.parent, style]}>
      <Feather name="corner-down-right" size={16} color={theme.navyText} />
      <Text style={styles.text}>{label}</Text>
    </View>
  )
}

export default ParentLabel
