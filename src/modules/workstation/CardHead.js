import { Text, View } from 'react-native'
import { useStyles } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import IconBadge from '../../components/IconBadge'

const makeStyles = (t) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  body: { flex: 1, gap: 1 },
  title: { fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
  subtitle: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, lineHeight: 17 },
})

/**
 * Encabezado de las tarjetas del puesto (y de la programación del turno): ícono tintado, título, subtítulo y algo a
 * la derecha (un conteo, una etiqueta). Es la misma jerarquía de ListRow, pero sin ser tocable.
 *
 * @param {string} icon - Ícono Feather
 * @param {string} [tint] - Tinte del ícono ('blue' por defecto)
 * @param {string} title
 * @param {string} [subtitle]
 * @param {React.ReactNode} [aside]
 */
const CardHead = ({ icon, tint = 'blue', title, subtitle, aside }) => {
  const styles = useStyles(makeStyles)
  return (
    <View style={styles.row}>
      <IconBadge icon={icon} tint={tint} size={40} />
      <View style={styles.body}>
        <Text style={styles.title}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      {aside}
    </View>
  )
}

export default CardHead
