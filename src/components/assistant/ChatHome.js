import { ActivityIndicator, ScrollView, Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useAuth } from '../../context/AuthContext'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { NAV_SPACE, navInsetOf, radius, cardShadow } from '../../theme/layout'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Button from '../Button'
import PressableScale from '../PressableScale'
import Reveal from '../Reveal'
import AssistantAvatar from './AssistantAvatar'
import { SUGGESTION_ICONS } from './assistant.config'

/**
 * Inicio del Chat IA: lo primero que se ve al entrar a la pestaña. Desde aquí se empieza una conversación nueva (con el
 * botón o con una pregunta sugerida) o se reanuda una de las recientes (AssistantHome + AssistantSidebar de la web).
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 20, gap: 14 },
  hero: { alignItems: 'center', paddingTop: 8, paddingBottom: 4, gap: 6 },
  name: { fontFamily: font.montserratBold, fontSize: 20, color: t.navyText, marginTop: 8 },
  hello: { fontFamily: font.poppins, fontSize: 14, color: t.textMuted },
  ask: { fontFamily: font.montserratBold, fontSize: 22, color: t.textEmphasis, textAlign: 'center' },
  section: { fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis, marginTop: 8 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.card, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border, ...cardShadow },
  cardIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: t.tints.blue.bg },
  cardText: { flex: 1 },
  cardTitle: { fontFamily: font.interSemi, fontSize: 14, color: t.textEmphasis },
  cardDesc: { fontFamily: font.inter, fontSize: 12.5, color: t.textMuted, marginTop: 2 },
  recent: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14, minHeight: 56, borderRadius: radius.card, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border },
  recentTitle: { flex: 1, fontFamily: font.interSemi, fontSize: 14, color: t.text },
  recentDate: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  muted: { fontFamily: font.inter, fontSize: 13, color: t.textMuted, textAlign: 'center', paddingVertical: 12 },
})

const shortDate = (value) => {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const today = new Date()
  const sameDay = date.toDateString() === today.toDateString()
  return sameDay
    ? date.toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' })
    : date.toLocaleDateString('es-CO', { day: 'numeric', month: 'short' })
}

const ChatHome = ({ chat, onNew, onAsk, onOpen }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const insets = useSafeAreaInsets()
  const { user } = useAuth()
  const person = user?.employee?.person
  const firstName = (person?.names ?? user?.username ?? '').split(' ')[0]

  return (
    <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: navInsetOf(insets) + NAV_SPACE + 16 }]} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
      <Reveal index={0}>
        <View style={styles.hero}>
          <AssistantAvatar size={210} decorative />
          <Text style={styles.name}>Blessi</Text>
          <Text style={styles.hello}>{firstName ? `Hola, ${firstName}` : 'Hola'}</Text>
          <Text style={styles.ask}>¿En qué te puedo ayudar hoy?</Text>
        </View>
      </Reveal>

      <Reveal index={1}>
        <Button title="Nueva conversación" icon="plus" onPress={onNew} />
      </Reveal>

      <Reveal index={2}>
        <View style={{ gap: 10 }}>
          {chat.suggestions.map((card) => (
            <PressableScale key={card.title} scaleTo={0.98} style={styles.card} onPress={() => onAsk(card)} accessibilityRole="button" accessibilityLabel={card.title}>
              <View style={styles.cardIcon}>
                <Feather name={SUGGESTION_ICONS[card.icon] ?? 'tag'} size={20} color={theme.blue} />
              </View>
              <View style={styles.cardText}>
                <Text style={styles.cardTitle}>{card.title}</Text>
                <Text style={styles.cardDesc}>{card.description}</Text>
              </View>
              <Feather name="arrow-up-right" size={18} color={theme.gray400} />
            </PressableScale>
          ))}
        </View>
      </Reveal>

      <Reveal index={3}>
        <Text style={styles.section}>Conversaciones recientes</Text>
        <View style={{ gap: 8, marginTop: 10 }}>
          {chat.loadingConversations ? (
            <ActivityIndicator color={theme.blue} style={{ paddingVertical: 16 }} />
          ) : chat.conversations.length === 0 ? (
            <Text style={styles.muted}>Aún no tienes conversaciones. Empieza una nueva.</Text>
          ) : (
            chat.conversations.map((item) => (
              <PressableScale key={item.id} scaleTo={0.98} style={styles.recent} onPress={() => onOpen(item.id)} accessibilityRole="button" accessibilityLabel={item.title}>
                <Feather name="message-circle" size={18} color={theme.gray500} />
                <Text style={styles.recentTitle} numberOfLines={1}>
                  {item.title}
                </Text>
                <Text style={styles.recentDate}>{shortDate(item.updatedAt)}</Text>
              </PressableScale>
            ))
          )}
        </View>
      </Reveal>
    </ScrollView>
  )
}

export default ChatHome
