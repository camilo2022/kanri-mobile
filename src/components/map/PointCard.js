import { Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { floatShadow, radius, size } from '../../theme/layout'
import Button from '../Button'
import PressableScale from '../PressableScale'
import Reveal from '../Reveal'
import StatusPill from '../StatusPill'

/**
 * Ficha del punto tocado en un GeoMap, sobre la parte de abajo del mapa.
 *
 * @param {string} title
 * @param {{ label, tone }} [status]
 * @param {Array<{ icon: string, text: string }>} [lines] - Las que no traigan texto se omiten
 * @param {{ label, icon, onPress }} [action]
 */
const makeStyles = (t) => ({
  card: { backgroundColor: t.surface, borderRadius: radius.card, padding: 14, gap: 6, ...floatShadow },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  title: { flex: 1, fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis, paddingTop: 2 },
  close: { width: size.touch, height: size.touch, marginTop: -12, marginRight: -10, marginBottom: -12, alignItems: 'center', justifyContent: 'center' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  text: { flex: 1, fontFamily: font.inter, fontSize: 13, lineHeight: 18, color: t.textMuted },
  action: { marginTop: 6 },
})

const PointCard = ({ title, status, lines = [], action, onClose }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  return (
    <Reveal distance={10} duration={220} style={styles.card}>
      <View style={styles.head}>
        <Text style={styles.title} numberOfLines={2}>
          {title}
        </Text>
        <PressableScale scaleTo={0.9} style={styles.close} onPress={onClose} accessibilityRole="button" accessibilityLabel="Cerrar ficha">
          <Feather name="x" size={18} color={theme.gray600} />
        </PressableScale>
      </View>
      {status ? <StatusPill label={status.label} tone={status.tone} /> : null}
      {lines
        .filter((line) => line.text)
        .map((line) => (
          <View key={line.icon} style={styles.line}>
            <Feather name={line.icon} size={14} color={theme.gray500} />
            <Text style={styles.text} numberOfLines={2}>
              {line.text}
            </Text>
          </View>
        ))}
      {action ? <Button title={action.label} icon={action.icon} size="sm" onPress={action.onPress} style={styles.action} /> : null}
    </Reveal>
  )
}

export default PointCard
