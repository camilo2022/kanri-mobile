import { useCallback, useEffect, useRef, useState } from 'react'
import * as Haptics from 'expo-haptics'
import AssistantChatService from '../services/assistantChat.service'
import { DEFAULT_MODEL, SUGGESTION_CARDS } from '../components/assistant/assistant.config'
import { replaceAction } from '../components/assistant/assistantAction'
import { toFile } from '../components/assistant/attachments'

/**
 * Estado del chat con Blessi (el AssistantContext de la web, sin sessionStorage: la pestaña Chat IA sigue montada mientras
 * se navega por la app). `status`: 'idle' | 'thinking' | 'error'. Una respuesta a la vez, como en la web.
 *
 * `onReply(message)` se llama solo con lo nuevo que dice Blessi (la respuesta que llega, incluidos errores y el tope
 * diario, y la tarjeta de preguntas al abrirse); nunca con lo que se carga del historial. Sirve para leerlo en voz alta.
 * `quiet`: sin vibración al llegar la respuesta (la lectura en voz alta ya avisa).
 * En vez de sonidos con archivos se usa una vibración corta al enviar y otra al llegar la respuesta (no en errores).
 */
const vibrate = (run) => {
  try {
    run()?.catch?.(() => {})
  } catch {
    // El dispositivo puede no tener vibración
  }
}

// Las tarjetas de preguntas activas se cierran cuando la persona escribe otra cosa o abre otra tarjeta
const closeFlows = (list, state = 'discarded') => list.map((message) => (message.type === 'questions' && message.state === 'active' ? { ...message, state } : message))

const useAssistantChat = ({ onReply, quiet = false } = {}) => {
  const [conversationId, setConversationId] = useState(null)
  const [messages, setMessages] = useState([])
  const [status, setStatus] = useState('idle')
  const [conversations, setConversations] = useState([])
  const [loadingConversations, setLoadingConversations] = useState(true)
  const [usage, setUsage] = useState({ used: 0, limit: 0 })
  const [model, setModelState] = useState(DEFAULT_MODEL)
  const [suggestions, setSuggestions] = useState(SUGGESTION_CARDS)
  const [opening, setOpening] = useState(false)
  const [draft, setDraft] = useState(null)
  const busy = useRef(false)
  const activeRun = useRef(null)
  const stopRequested = useRef(false)
  const replyRef = useRef(onReply)
  const quietRef = useRef(quiet)

  useEffect(() => {
    replyRef.current = onReply
    quietRef.current = quiet
  }, [onReply, quiet])

  const refreshConversations = useCallback(async () => {
    setConversations(await AssistantChatService.listConversations())
    setLoadingConversations(false)
  }, [])

  const refreshSuggestions = useCallback(async () => {
    const loaded = await AssistantChatService.getSuggestions()
    if (loaded?.length) setSuggestions(loaded)
  }, [])

  // Carga inicial: cada petición pone su estado al responder (nunca de forma síncrona dentro del efecto)
  useEffect(() => {
    AssistantChatService.listConversations().then((list) => {
      setConversations(list)
      setLoadingConversations(false)
    })
    AssistantChatService.getSuggestions().then((loaded) => {
      if (loaded?.length) setSuggestions(loaded)
    })
    AssistantChatService.getUsage().then(setUsage)
  }, [])

  // El modelo elegido vale mientras el chat esté abierto: al volver a entrar empieza otra vez con Haiku
  const setModel = useCallback((value) => setModelState(value), [])

  // `files`: [{ file: { uri, name, type }, kind }] como los pide el servicio; `context`: datos ocultos de la tarjeta de preguntas;
  // `clarificationReply`: es la respuesta a una aclaración de Blessi (no cuenta en el límite diario); `clarificationAnswers`: lo
  // elegido en ella. Siempre viaja el modelo elegido. `userMessageId`: la burbuja de la persona, que se quita si se detiene la respuesta.
  const deliver = async (id, text, files = [], context = null, clarificationReply = false, clarificationAnswers = null, userMessageId = null) => {
    const attempt = { runId: null, userMessageId, text, files, clarificationReply }
    activeRun.current = attempt
    stopRequested.current = false
    setStatus('thinking')
    const response = await AssistantChatService.sendMessage(id, text, model, files, context, clarificationReply, clarificationAnswers, ({ runId }) => {
      attempt.runId = runId
      // Se pidió detener antes de que el servidor devolviera el run: se detiene en cuanto se conoce
      if (stopRequested.current) AssistantChatService.cancelRun(runId)
    })
    activeRun.current = null
    if (response.cancelled) {
      // Nada de ese turno queda: se quita lo que la persona envió y su texto vuelve a la caja (una aclaración no lo necesita)
      setMessages((current) => current.filter((message) => message.id !== userMessageId))
      if (response.conversationId) setConversationId(response.conversationId)
      if (!clarificationReply && text) setDraft({ text, nonce: Date.now() })
      setStatus('idle')
      busy.current = false
      refreshConversations()
      return
    }
    setMessages((current) => [...current, response.message])
    if (response.conversationId) setConversationId(response.conversationId)
    if (response.usage) setUsage((current) => ({ ...current, ...response.usage }))
    setStatus(response.message.type === 'error' ? 'error' : 'idle')
    busy.current = false
    refreshConversations()
    if (response.message.type !== 'error' && !quietRef.current) vibrate(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success))
    replyRef.current?.(response.message)
  }

  const userMessage = (text, attachments = [], extra = {}) => ({ id: `u-${Date.now()}`, role: 'user', type: 'text', text, attachments, ...extra })

  /** Detiene la respuesta en curso (POST /runs/{run_id}/cancel). Sin run_id aún, queda pedido y se detiene al conocerlo. */
  const stop = async () => {
    if (status !== 'thinking') return
    stopRequested.current = true
    const run = activeRun.current
    if (!run?.runId) return
    if ((await AssistantChatService.cancelRun(run.runId)) === null) stopRequested.current = false
  }

  /**
   * Envía lo escrito con sus adjuntos locales ({ uri, name, size, type, kind }). `fresh`: empieza una conversación nueva
   * aunque el estado aún tenga el id de la anterior (pregunta sugerida). `context`: datos ocultos para Blessi.
   */
  const send = async (text, { files = [], context = null, fresh = false } = {}) => {
    const clean = (text ?? '').trim()
    if ((!clean && !files.length) || busy.current) return
    busy.current = true
    vibrate(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light))
    const attachments = files.map(({ uri, name, size, kind }) => ({ uri, name, size, kind, available: true }))
    const mine = userMessage(clean, attachments)
    setMessages((current) => [...closeFlows(current), mine])
    await deliver(
      fresh ? null : conversationId,
      clean,
      files.map((item) => ({ file: toFile(item), kind: item.kind })),
      context,
      false,
      null,
      mine.id,
    )
  }

  // Reenvía el mismo texto, adjuntos, contexto y marca de aclaración; se quita la burbuja de error, la del usuario se queda
  const retry = async (messageId, text, files = [], context = null, clarificationReply = false, clarificationAnswers = null) => {
    if (busy.current) return
    busy.current = true
    setMessages((current) => current.filter((message) => message.id !== messageId))
    await deliver(conversationId, text, files ?? [], context ?? null, !!clarificationReply, clarificationReply ? (clarificationAnswers ?? null) : null)
  }

  /** Muestra la tarjeta de preguntas de una sugerencia del inicio (la conversación se crea al pulsar «Preguntar»). */
  const openFlow = (card) => {
    if (busy.current) return
    const message = { id: `q-${Date.now()}`, role: 'assistant', type: 'questions', text: card.flow.intro ?? '', title: card.title, flow: card.flow, state: 'active' }
    setMessages((current) => [...closeFlows(current), message])
    replyRef.current?.(message)
  }

  /**
   * La tarjeta se respondió: queda el resumen y la pregunta armada se envía como un mensaje normal. Si la tarjeta era una
   * aclaración de Blessi, se envía con `clarification_reply`.
   */
  const answerFlow = async (messageId, { question, context, summary, answers }) => {
    if (busy.current) return
    busy.current = true
    vibrate(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light))
    const clarification = !!messages.find((message) => message.id === messageId)?.clarification
    // La respuesta a una aclaración no se dibuja como burbuja: va oculta y lo elegido queda en la tarjeta
    const mine = userMessage(question, [], answers ? { clarificationAnswers: answers, hidden: true } : {})
    setMessages((current) => [...current.map((message) => (message.id === messageId ? { ...message, state: 'answered', summary } : message)), mine])
    await deliver(conversationId, question, [], context, clarification, clarification ? answers : null, mine.id)
  }

  const discardFlow = (messageId) =>
    setMessages((current) => current.map((message) => (message.id === messageId && message.state === 'active' ? { ...message, state: 'discarded' } : message)))

  /**
   * Confirma o cancela la tarjeta de acción de un mensaje de Blessi y pone en su lugar la tarjeta que devuelve la API (no
   * se vuelve a pedir la conversación). Los errores (422 con `errors` por campo) se relanzan para que la tarjeta los
   * muestre. No usa `busy`: se puede resolver aunque Blessi esté respondiendo otra cosa.
   */
  const resolveAction = async (messageId, decision, payload) => {
    const action = await AssistantChatService.resolveAction(messageId, decision, payload)
    // Un mensaje puede traer varias tarjetas (lotes): se cambia solo la del ticket que se resolvió
    setMessages((current) =>
      current.map((message) => {
        if (message.messageId !== messageId || !message.actions?.some((item) => item.ticket === action.ticket)) return message
        const actions = replaceAction(message.actions, action)
        return { ...message, actions, action: actions[0] ?? null }
      }),
    )
    return action
  }

  /** Abre una conversación anterior para seguirla. Devuelve false si no se pudo abrir. */
  const selectConversation = async (id) => {
    if (busy.current) return false
    setOpening(true)
    try {
      setMessages(await AssistantChatService.getConversation(id))
      setConversationId(id)
      setStatus('idle')
      return true
    } catch {
      refreshConversations()
      return false
    } finally {
      setOpening(false)
    }
  }

  const newConversation = () => {
    if (busy.current) return false
    setConversationId(null)
    setMessages([])
    // Cada chat nuevo vuelve a Haiku (guía sección 21)
    setModelState(DEFAULT_MODEL)
    setStatus('idle')
    refreshSuggestions()
    return true
  }

  return {
    conversationId,
    messages,
    status,
    conversations,
    loadingConversations,
    usage,
    model,
    setModel,
    suggestions,
    opening,
    send,
    stop,
    draft,
    retry,
    openFlow,
    answerFlow,
    discardFlow,
    resolveAction,
    selectConversation,
    newConversation,
    refreshConversations,
    loadTable: AssistantChatService.getTable,
  }
}

export default useAssistantChat
