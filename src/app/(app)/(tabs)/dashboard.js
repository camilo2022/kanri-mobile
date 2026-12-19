import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, BackHandler, Dimensions, KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Feather from '@expo/vector-icons/Feather'
import { useFocusEffect, useIsFocused } from 'expo-router'
import { useStyles, useTheme } from '../../../theme/ThemeContext'
import { font } from '../../../theme/fonts'
import { NAV_SPACE, navInsetOf } from '../../../theme/layout'
import { useAuth } from '../../../context/AuthContext'
import { useToast } from '../../../context/ToastContext'
import useKeyboard from '../../../hooks/useKeyboard'
import EmptyState from '../../../components/EmptyState'
import useAssistantChat from '../../../hooks/useAssistantChat'
import useAutoRead from '../../../hooks/useAutoRead'
import Dots from '../../../components/Dots'
import PressableScale from '../../../components/PressableScale'
import TabHeader from '../../../components/TabHeader'
import BlessiMark from '../../../components/assistant/BlessiMark'
import ChatHome from '../../../components/assistant/ChatHome'
import ChatMessage from '../../../components/assistant/ChatMessage'
import Composer from '../../../components/assistant/Composer'
import ModelPicker from '../../../components/assistant/ModelPicker'
import { firstQuestionOf } from '../../../components/assistant/QuestionCard'

/**
 * Chat IA (la pestaña de la barra de abajo; la ruta sigue siendo /dashboard): la conversación con Blessi, la asistente
 * de Kanri. No es una burbuja emergente: es esta pantalla. Al entrar se ve el inicio (nueva conversación, preguntas
 * sugeridas y conversaciones recientes) y de ahí se pasa a la conversación. La pestaña siempre está en la barra de
 * abajo; el backend exige el permiso `assistant.chat` en cada llamada. Estado y llamadas en hooks/useAssistantChat.js y services/assistantChat.service.js.
 * En la cabecera de la conversación está el interruptor «Leer respuestas» (hooks/useAutoRead.js): encendido, cada
 * respuesta nueva se lee en voz alta; se calla al enviar, al salir de la conversación o de la pestaña.
 */
const SONNET = 'claude-sonnet-5-5'

const makeStyles = (t) => ({
  screen: { flex: 1, backgroundColor: t.bg },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingBottom: 10, backgroundColor: t.bg },
  back: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: t.surface, borderWidth: 1, borderColor: t.border },
  readOn: { backgroundColor: t.tints.navy.bg, borderColor: t.tints.navy.bg },
  barTitle: { flex: 1 },
  name: { fontFamily: font.montserratBold, fontSize: 17, color: t.textEmphasis },
  usage: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  list: { paddingTop: 8, paddingBottom: 12 },
  thinking: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, marginBottom: 12 },
  thinkingBubble: { paddingVertical: 14, paddingHorizontal: 16, borderRadius: 18, borderBottomLeftRadius: 6, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  empty: { alignItems: 'center', gap: 10, paddingTop: 40, paddingHorizontal: 30 },
  emptyText: { fontFamily: font.inter, fontSize: 14, color: t.textMuted, textAlign: 'center' },
})

const Conversation = ({ chat, autoRead, onBack, onToggleRead }) => {
  const styles = useStyles(makeStyles)
  const { can } = useAuth()
  const { theme } = useTheme()
  const insets = useSafeAreaInsets()
  const keyboard = useKeyboard()
  const scroll = useRef(null)
  const frame = useRef(null)
  const [lift, setLift] = useState(0)
  const thinking = chat.status === 'thinking'

  // Android: la ventana no se encoge con el teclado (edge-to-edge); se sube lo que el teclado tape del marco
  useEffect(() => {
    if (Platform.OS !== 'android') return
    if (!keyboard.open) {
      frame.current?.measure(() => setLift(0))
      return
    }
    frame.current?.measure((x, y, width, height, pageX, pageY) => {
      const top = keyboard.top ?? Dimensions.get('screen').height - keyboard.height
      setLift(Math.max(0, Math.round(pageY + height - top)))
    })
  }, [keyboard.open, keyboard.top, keyboard.height])

  const toEnd = useCallback(() => scroll.current?.scrollToEnd({ animated: true }), [])
  useEffect(() => {
    const timer = setTimeout(toEnd, 80)
    return () => clearTimeout(timer)
  }, [chat.messages.length, thinking, lift, toEnd])

  const bottom = keyboard.open ? 8 : navInsetOf(insets) + NAV_SPACE + 4
  const usage = chat.usage.limit ? `${chat.usage.used} / ${chat.usage.limit} consultas` : ''

  // Enviar (escribiendo, respondiendo una tarjeta o reintentando) corta la voz que esté sonando
  const send = (text, files) => {
    autoRead.stop()
    chat.send(text, { files })
  }
  const answer = (id, value) => {
    autoRead.stop()
    chat.answerFlow(id, value)
  }
  const retry = (...args) => {
    autoRead.stop()
    chat.retry(...args)
  }

  const body = (
    <>
      <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={styles.list} keyboardShouldPersistTaps="handled" onContentSizeChange={toEnd}>
        {chat.messages.length === 0 ? (
          <View style={styles.empty}>
            <BlessiMark size={190} />
            <Text style={styles.emptyText}>Escríbele a Blessi lo que quieres consultar.</Text>
          </View>
        ) : null}
        {chat.messages.map((message) => (
          <ChatMessage key={message.id} message={message} onRetry={retry} loadTable={chat.loadTable} onAnswer={answer} onDiscard={chat.discardFlow} onResolveAction={chat.resolveAction} canWrite={can('assistant.chat.write')} busy={thinking} speakingId={autoRead.speakingId} />
        ))}
        {thinking ? (
          <View style={styles.thinking}>
            <BlessiMark size={46} state="think" />
            <View style={styles.thinkingBubble}>
              <Dots />
            </View>
          </View>
        ) : null}
      </ScrollView>
      <View style={{ paddingBottom: bottom }}>
        <Composer onSend={send} onStop={chat.stop} draft={chat.draft} disabled={thinking} canAttach={chat.model === SONNET} />
      </View>
    </>
  )

  return (
    <View ref={frame} collapsable={false} style={[styles.screen, { paddingBottom: lift }]}>
      <View style={[styles.bar, { paddingTop: insets.top + 8 }]}>
        <PressableScale scaleTo={0.92} style={styles.back} onPress={onBack} accessibilityRole="button" accessibilityLabel="Volver al inicio del chat">
          <Feather name="arrow-left" size={20} color={theme.text} />
        </PressableScale>
        <View style={styles.barTitle}>
          <Text style={styles.name}>Blessi</Text>
          {usage ? <Text style={styles.usage}>{usage}</Text> : null}
        </View>
        {autoRead.speaking ? (
          <PressableScale scaleTo={0.92} style={[styles.back, styles.readOn]} onPress={autoRead.stop} accessibilityRole="button" accessibilityLabel="Detener la lectura">
            <Feather name="square" size={16} color={theme.navyText} />
          </PressableScale>
        ) : autoRead.supported ? (
          <PressableScale
            scaleTo={0.92}
            style={[styles.back, autoRead.enabled && styles.readOn]}
            onPress={onToggleRead}
            accessibilityRole="switch"
            accessibilityState={{ checked: autoRead.enabled }}
            accessibilityLabel="Leer respuestas"
          >
            <Feather name={autoRead.enabled ? 'volume-2' : 'volume-x'} size={19} color={autoRead.enabled ? theme.navyText : theme.gray400} />
          </PressableScale>
        ) : null}
        <ModelPicker model={chat.model} onChange={chat.setModel} disabled={thinking} />
      </View>
      {Platform.OS === 'ios' ? (
        <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
          {body}
        </KeyboardAvoidingView>
      ) : (
        body
      )}
    </View>
  )
}

const ChatTab = () => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const toast = useToast()
  const autoRead = useAutoRead()
  const { speak, stop } = autoRead

  // Solo lo nuevo que dice Blessi (nunca el historial). De la tarjeta de preguntas se lee la intro y la primera pregunta.
  const onReply = useCallback(
    (message) => {
      if (message.type === 'questions') speak(message.id, [message.text, firstQuestionOf(message.flow)].filter(Boolean).join('\n'))
      else speak(message.id, message.text)
    },
    [speak],
  )
  const chat = useAssistantChat({ onReply, quiet: autoRead.enabled })
  const focused = useIsFocused()
  const [view, setView] = useState('home')

  // Al salir de la pestaña se calla
  useFocusEffect(useCallback(() => () => stop(), [stop]))

  const goHome = useCallback(() => {
    stop()
    setView('home')
  }, [stop])

  // El atrás de Android regresa del chat al inicio del Chat IA
  useEffect(() => {
    if (!focused || view !== 'chat') return undefined
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      goHome()
      return true
    })
    return () => subscription.remove()
  }, [focused, view, goHome])

  const startNew = () => {
    stop()
    if (chat.newConversation()) setView('chat')
  }
  const ask = (card) => {
    stop()
    if (!chat.newConversation()) return
    setView('chat')
    if (card.flow) chat.openFlow(card)
    else chat.send(card.question, { fresh: true })
  }
  const open = async (id) => {
    stop()
    if (await chat.selectConversation(id)) setView('chat')
  }
  const toggleRead = async () => {
    if (await autoRead.toggle()) toast.info('Blessi leerá las respuestas en voz alta')
  }

  if (view === 'chat') return <Conversation chat={chat} autoRead={autoRead} onBack={goHome} onToggleRead={toggleRead} />

  return (
    <View style={styles.screen}>
      <TabHeader title="Chat IA" subtitle="Blessi, tu asistente de Kanri" />
      {chat.opening ? (
        <View style={styles.center}>
          <ActivityIndicator color={theme.blue} />
        </View>
      ) : (
        <ChatHome chat={chat} onNew={startNew} onAsk={ask} onOpen={open} />
      )}
    </View>
  )
}

// Sin el permiso assistant.chat no se pide nada al backend: la pestaña solo avisa que no hay acceso
const Dashboard = () => {
  const { can } = useAuth()
  const styles = useStyles(makeStyles)
  if (can('assistant.chat')) return <ChatTab />
  return (
    <View style={styles.screen}>
      <TabHeader title="Chat IA" subtitle="Blessi, tu asistente de Kanri" />
      <EmptyState icon="lock" tint="amber" title="No tienes permiso" text="Tu usuario no tiene permiso para usar el chat de Blessi. Pídele a un administrador que te lo asigne." />
    </View>
  )
}

export default Dashboard
