import { Text, View } from 'react-native'
import Reveal from './Reveal'
import Ionicons from '@expo/vector-icons/Ionicons'
import { useStyles, useTheme } from '../theme/ThemeContext'
import { cardShadow, radius } from '../theme/layout'
import { font } from '../theme/fonts'

/**
 * Tarjeta de agrupación (la `CCard shadow-sm border-0` de la web, con las esquinas y la sombra del móvil). Arriba,
 * opcionalmente, el título con el triángulo rojo de la marca (#c21111) en Montserrat bold y un texto a la derecha
 * (`aside`: un conteo, una etiqueta…).
 *
 * @param {string} [title]
 * @param {React.ReactNode} [aside] - Contenido a la derecha del título
 * @param {boolean} [flush] - Sin padding interior (para listas de filas planas con separadores a todo el ancho)
 */
const makeStyles = (t) => ({
  card: { backgroundColor: t.surface, borderRadius: radius.lg, padding: 16, marginBottom: 16, ...cardShadow },
  flush: { padding: 0, overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12, marginLeft: -6 },
  headFlush: { paddingHorizontal: 16, paddingTop: 16, marginBottom: 4, marginLeft: 10 },
  titleText: { flex: 1, fontFamily: font.montserratBold, fontSize: 16, color: t.textEmphasis },
})

const PageCard = ({ title, aside, flush = false, children, style }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  return (
    <Reveal distance={10} duration={320} style={[styles.card, flush && styles.flush, style]}>
      {title ? (
        <View style={[styles.head, flush && styles.headFlush]}>
          <Ionicons name="caret-forward" size={22} color={theme.red} />
          <Text style={styles.titleText}>{title}</Text>
          {aside}
        </View>
      ) : null}
      {children}
    </Reveal>
  )
}

export default PageCard
