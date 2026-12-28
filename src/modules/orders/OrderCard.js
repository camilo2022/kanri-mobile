import { Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import PressableScale from '../../components/PressableScale'
import StatusPill from '../../components/StatusPill'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius } from '../../theme/layout'
import { personName } from '../../utils/personName'
import { formatDateTime } from '../visits/visit'
import { STATUS_TONES, branchName, dispatchText, plural } from './order'

/** Tarjeta de un pedido: consecutivo, para quién es, en qué estado va y cuándo se despacha. */
const makeStyles = (t) => ({
  card: { backgroundColor: t.surface, borderRadius: radius.card, padding: 14, gap: 6, ...cardShadow },
  off: { opacity: 0.6 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  code: { fontFamily: font.montserratBold, fontSize: 16, color: t.textEmphasis },
  date: { flexShrink: 1, fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  company: { fontFamily: font.interSemi, fontSize: 14, lineHeight: 19, color: t.textEmphasis },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  text: { flex: 1, fontFamily: font.inter, fontSize: 13, lineHeight: 18, color: t.textMuted },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 },
})

const OrderCard = ({ order, onPress }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const lines = [
    { icon: 'map-pin', text: branchName(order.branch) },
    { icon: 'user', text: personName(order.creator?.employee?.person) || order.creator?.username },
    { icon: 'truck', text: [dispatchText(order), plural(order.details_count ?? 0, 'referencia', 'referencias')].join(' · ') },
  ].filter((line) => line.text)

  return (
    <PressableScale scaleTo={0.975} style={[styles.card, order.status_seller === 'Cancelado' && styles.off]} onPress={onPress} accessibilityRole="button">
      <View style={styles.head}>
        <Text style={styles.code}>{order.consecutive}</Text>
        <Text style={styles.date}>{formatDateTime(order.created_at)}</Text>
      </View>
      <Text style={styles.company} numberOfLines={2}>
        {order.branch?.company?.name}
      </Text>
      {lines.map((line) => (
        <View key={line.icon} style={styles.line}>
          <Feather name={line.icon} size={14} color={theme.gray500} />
          <Text style={styles.text} numberOfLines={1}>
            {line.text}
          </Text>
        </View>
      ))}
      <View style={styles.pills}>
        <StatusPill label={`Vendedor: ${order.status_seller}`} tone={STATUS_TONES[order.status_seller]} />
        <StatusPill label={`Cartera: ${order.status_managed}`} tone={STATUS_TONES[order.status_managed]} />
      </View>
    </PressableScale>
  )
}

export default OrderCard
