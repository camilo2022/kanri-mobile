import { Text, View } from 'react-native'
import { font } from '../../theme/fonts'
import { useTheme } from '../../theme/ThemeContext'

/**
 * Pastilla de prioridad con los colores que manda el backend para cada nivel (Muy baja … Muy alta). Son colores
 * semánticos del dato, no del tema, por eso van fijos en el estilo y no en useStyles. Como la web: "Nivel N - etiqueta"
 * y, si la orden no tiene prioridad, "Sin prioridad" en gris (con `showEmpty`).
 */
const PriorityPill = ({ level, showEmpty = true }) => {
  const { theme } = useTheme()
  if (!level) {
    if (!showEmpty) return null
    return (
      <View style={{ borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, alignSelf: 'flex-start', backgroundColor: theme.surfaceAlt }}>
        <Text style={{ fontFamily: font.interSemi, fontSize: 11, color: theme.gray500 }}>Sin prioridad</Text>
      </View>
    )
  }
  return (
    <View style={{ borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, alignSelf: 'flex-start', backgroundColor: level.background }}>
      <Text style={{ fontFamily: font.interSemi, fontSize: 11, color: level.color }}>
        Nivel {level.value} - {level.label}
      </Text>
    </View>
  )
}

export default PriorityPill
