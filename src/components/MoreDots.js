import { View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useStyles, useTheme } from '../theme/ThemeContext'

/**
 * Los tres puntos de las tarjetas de los listados: dentro de un círculo gris para que se note que ahí se tocan las
 * opciones del registro. Es solo el dibujo; el toque lo recibe la tarjeta.
 */
const makeStyles = (t) => ({
  circle: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: t.gray200 },
})

const MoreDots = () => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  return (
    <View style={styles.circle}>
      <Feather name="more-vertical" size={18} color={theme.gray600} />
    </View>
  )
}

export default MoreDots
