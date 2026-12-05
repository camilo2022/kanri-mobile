import { Fragment } from 'react'
import { Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useStyles, useTheme } from '../theme/ThemeContext'
import { font } from '../theme/fonts'

/**
 * Dónde está parado el usuario: "Marca › Categoría › Subcategoría" (Gestión de Colecciones y Gestión de Producción).
 * Recibe solo los nombres que existen; el último, que es el lugar actual, va resaltado.
 *
 * @param {Array<string|null|undefined>} parts
 */
const makeStyles = (t) => ({
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 4 },
  part: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  current: { fontFamily: font.interSemi, color: t.textEmphasis },
})

const LocationPath = ({ parts = [] }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const names = parts.filter(Boolean)
  if (names.length === 0) return null
  return (
    <View style={styles.row} accessibilityLabel={`Ubicación: ${names.join(', ')}`}>
      {names.map((name, index) => (
        <Fragment key={`${index}-${name}`}>
          {index > 0 ? <Feather name="chevron-right" size={13} color={theme.gray400} /> : null}
          <Text style={[styles.part, index === names.length - 1 && styles.current]}>{name}</Text>
        </Fragment>
      ))}
    </View>
  )
}

export default LocationPath
