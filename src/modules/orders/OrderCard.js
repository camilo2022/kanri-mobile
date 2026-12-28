import { Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import PressableScale from '../../components/PressableScale'
import StatusPill from '../../components/StatusPill'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius } from '../../theme/layout'
import { personName } from '../../utils/personName'
import { formatDateTime } from '../visits/visit'
import { STATUS_TONES, addressOf, branchName, plural } from './order'

/** Tarjeta de un pedido: consecutivo, para quién es, quién lo gestiona, cuántas unidades lleva y en qué estado va. */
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

const nameOf = (user) => personName(user?.employee?.person) || user?.username

const OrderCard = ({ order, onPress }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const lines = [
    { icon: 'home', text: branchName(order.branch) },
    { icon: 'map-pin', text: [addressOf(order.branch), order.branch?.location?.name].filter(Boolean).join(' · ') },
    { icon: 'user', text: nameOf(order.creator) },
    { icon: 'user-check', text: order.status_managed === 'Pendiente' ? null : nameOf(order.status_managed_by) },
    { icon: 'package', text: plural(order.units ?? 0, 'unidad', 'unidades') },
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
