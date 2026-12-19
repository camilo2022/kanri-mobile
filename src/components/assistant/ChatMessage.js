import { Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { radius } from '../../theme/layout'
import PressableScale from '../PressableScale'
import ActionCard from './ActionCard'
import ActionPanel from './ActionPanel'
import AttachmentChips from './AttachmentChips'
import BlessiMark from './BlessiMark'
import ChatLinks from './ChatLinks'
import ChatTable from './ChatTable'
import ChatText from './ChatText'
import FailureList from './FailureList'
import QuestionCard from './QuestionCard'
import { actionsOf, usesPanel } from './assistantAction'

/**
 * Un mensaje del chat (AssistantMessage de la web): el de Blessi a la izquierda con su avatar y el de la persona a la
 * derecha en azul de marca. La burbuja lleva solo el texto y las tablas (sin texto ni tablas no se dibuja); debajo, en
 * la misma columna, van la tarjeta de preguntas (con la pastilla «Blessi te pregunta» mientras está activa), los
 * adjuntos enviados y los botones de PDF y fotos. Errores con «Reintentar» y el aviso del tope diario con la hora en que
 * se reinicia. Mientras se lee en voz alta (`speakingId`), Blessi pasa a «hablando». Si Blessi propone una acción
 * (`message.actions`, una o varias), debajo de la burbuja va su tarjeta para confirmarla o descartarla (ActionCard); con más
 * de 5 va un solo panel (ActionPanel) y los lotes que no se pudieron preparar salen en una lista (FailureList). La
 * respuesta a una aclaración (`message.hidden`) no se dibuja: lo elegido queda en la tarjeta de preguntas.
 */
const makeStyles = (t) => ({
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginBottom: 12, paddingHorizontal: 12 },
  rowMine: { justifyContent: 'flex-end' },
  rowTop: { alignItems: 'flex-start' },
  column: { maxWidth: '86%', flexShrink: 1, alignItems: 'flex-start' },
  columnMine: { alignItems: 'flex-end' },
  columnWide: { width: '86%', alignItems: 'stretch' },
  bubble: { maxWidth: '100%', alignSelf: 'flex-start', paddingVertical: 10, paddingHorizontal: 14, borderRadius: 18, borderBottomLeftRadius: 6, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border },
  bubbleMine: { alignSelf: 'flex-end', backgroundColor: t.blue, borderColor: t.blue, borderBottomLeftRadius: 18, borderBottomRightRadius: 6 },
  bubbleError: { borderColor: t.danger, backgroundColor: t.dangerSoft },
  retry: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', marginTop: 8, minHeight: 40, paddingHorizontal: 14, borderRadius: radius.chip, borderWidth: 1, borderColor: t.danger },
  retryText: { fontFamily: font.poppinsSemi, fontSize: 13, color: t.danger },
  limit: { marginTop: 8, padding: 10, borderRadius: radius.input, backgroundColor: t.surfaceAlt },
  limitText: { fontFamily: font.inter, fontSize: 13, color: t.text },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', marginTop: 8, marginBottom: 6, paddingVertical: 4, paddingLeft: 10, paddingRight: 8, borderRadius: radius.chip, backgroundColor: t.tints.navy.bg },
  pillDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: t.navyText },
  pillText: { fontFamily: font.interSemi, fontSize: 12, color: t.navyText },
  cardGap: { marginTop: 8 },
})

const ChatMessage = ({ message, onRetry, loadTable, onAnswer, onDiscard, onResolveAction, canWrite, busy, speakingId }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const mine = message.role === 'user'
  const error = message.type === 'error'
  const questions = message.type === 'questions'
  const speaking = !mine && speakingId === message.id
  const color = mine ? theme.onBrand : error ? theme.dangerDark : theme.text
  const actions = !mine ? actionsOf(message) : []
  const failures = !mine ? (message.actionFailures ?? []) : []
  const hasBubble = !!message.text || message.tables?.length > 0 || error || message.type === 'limit'

  if (message.hidden) return null

  return (
    <View style={[styles.row, mine && styles.rowMine, questions && styles.rowTop]}>
      {mine ? null : <BlessiMark size={46} state={speaking ? 'talk' : 'idle'} animated={speaking} />}
      <View style={[styles.column, mine && styles.columnMine, (questions || actions.length > 0 || failures.length > 0) && styles.columnWide]}>
        {hasBubble ? (
          <View style={[styles.bubble, mine && styles.bubbleMine, error && styles.bubbleError]}>
            {message.text ? <ChatText text={message.text} color={color} /> : null}
            {message.tables?.map((table) => (
              <ChatTable key={table.index} messageId={message.messageId} table={table} loadTable={loadTable} />
            ))}
            {error ? (
              <PressableScale scaleTo={0.97} style={styles.retry} onPress={() => onRetry(message.id, message.retryText, message.retryFiles, message.retryContext, message.retryClarification, message.retryAnswers)} accessibilityRole="button">
                <Feather name="rotate-ccw" size={14} color={theme.danger} />
                <Text style={styles.retryText}>Reintentar</Text>
              </PressableScale>
            ) : null}
            {message.type === 'limit' ? (
              <View style={styles.limit}>
                <Text style={styles.limitText}>
                  Tus consultas se reinician el <Text style={{ fontFamily: font.interBold }}>{message.resetAt}</Text>.
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}
        {questions ? (
          <>
            {message.state === 'active' ? (
              <View style={styles.pill}>
                <View style={styles.pillDot} />
                <Text style={styles.pillText}>Blessi te pregunta</Text>
                <Feather name="chevron-right" size={13} color={theme.navyText} />
              </View>
            ) : (
              <View style={styles.cardGap} />
            )}
            <QuestionCard message={message} disabled={busy} onSubmit={(answer) => onAnswer(message.id, answer)} onDiscard={() => onDiscard(message.id)} />
          </>
        ) : null}
        {usesPanel(actions) ? (
          <ActionPanel actions={actions} canWrite={canWrite} onResolve={onResolveAction} />
        ) : (
          actions.map((action) => <ActionCard key={`${action.ticket}-${action.status}`} action={action} canWrite={canWrite} onResolve={onResolveAction} />)
        )}
        {failures.length > 0 ? <FailureList rows={failures} /> : null}
        {message.attachments?.length > 0 ? <AttachmentChips attachments={message.attachments} mine={mine} /> : null}
        {message.links?.length > 0 ? <ChatLinks links={message.links} /> : null}
      </View>
    </View>
  )
}

export default ChatMessage
