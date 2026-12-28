import { Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import PressableScale from '../../components/PressableScale'
import StatusPill from '../../components/StatusPill'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius } from '../../theme/layout'
import { formatDate } from '../people/List'
import { STATUS_TONES, formatDateTime, formatDistance, isOpen, visitedLevels } from './visit'

/**
 * Tarjeta de una visita: a quién se visita, dónde, cuándo y en qué estado está.
 */
const makeStyles = (t) => ({
  card: { backgroundColor: t.surface, borderRadius: radius.card, padding: 14, gap: 6, ...cardShadow },
  off: { opacity: 0.6 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  date: { fontFamily: font.interSemi, fontSize: 13, color: t.textMuted },
  name: { fontFamily: font.montserratBold, fontSize: 16, color: t.textEmphasis },
  level: { fontFamily: font.interSemi, fontSize: 13, lineHeight: 18, color: t.textEmphasis },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  text: { flex: 1, fontFamily: font.inter, fontSize: 13, lineHeight: 18, color: t.textMuted },
  warning: { color: t.warningDark },
})

const VisitCard = ({ visit, onPress }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const address = visit.visited_type === 'branch' ? [visit.visited?.address, visit.visited?.neighborhood].filter(Boolean).join(', ') : ''
  const outside = visit.started_at && visit.distance !== null && !visit.branch_id
  const lines = [
    address && { icon: 'map-pin', text: address },
    visit.started_at && { icon: 'play', text: `Inicio: ${formatDateTime(visit.started_at)}` },
    visit.ended_at && { icon: 'flag', text: `Fin: ${formatDateTime(visit.ended_at)}` },
    visit.status === 'Efectiva' && isOpen(visit) && { icon: 'alert-circle', text: 'Falta finalizarla', warning: true },
    outside && { icon: 'alert-triangle', text: `Fuera del radio: a ${formatDistance(visit.distance)}`, warning: true },
  ].filter(Boolean)

  return (
    <PressableScale scaleTo={0.975} style={[styles.card, visit.status === 'Cancelada' && styles.off]} onPress={onPress} accessibilityRole="button">
      <View style={styles.head}>
        <Text style={styles.date}>{formatDate(visit.scheduled_date)}</Text>
        <StatusPill label={visit.status} tone={STATUS_TONES[visit.status]} />
      </View>
      {visitedLevels(visit).map(({ label, value }, index) => (
        <Text key={label} style={index ? styles.level : styles.name} numberOfLines={2}>
          {index ? `${label}: ${value}` : value}
        </Text>
      ))}
      {lines.map((line) => (
        <View key={line.icon} style={styles.line}>
          <Feather name={line.icon} size={14} color={line.warning ? theme.warningDark : theme.gray500} />
          <Text style={[styles.text, line.warning && styles.warning]} numberOfLines={2}>
            {line.text}
          </Text>
        </View>
      ))}
    </PressableScale>
  )
}

export default VisitCard
