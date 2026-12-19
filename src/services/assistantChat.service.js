import { Directory, File, Paths } from 'expo-file-system'
import api, { toApiError } from '../api/api'
import { API_URL } from '../config'
import { getToken } from '../api/token'
import { connectEcho } from '../utils/echo'
import { MULTIPART } from './multipart'

/**
 * Chat con Blessi (kanri-frontend/src/services/assistant-chat.service.js). Rutas de kanri-backend/routes/api.php bajo
 * /assistant/chat (permiso assistant.chat). Responder tarda, así que POST /messages solo acepta el mensaje (202) y la
 * respuesta se recoge consultando GET /runs/{run_id} cada 2 s; si Reverb está encendido, el evento `.assistant.reply`
 * adelanta esa consulta.
 */
const POLL_MS = 2000
const GIVE_UP_MS = 180000
const REPLY_EVENT = '.assistant.reply'
const EMPTY_REPLY = 'Perdón, no puedo contestar esa pregunta o no tengo esa información. Intenta decirlo de otra forma.'

const failureMessage = (error) =>
  error?.response?.data?.errors?.message?.[0] ??
  Object.values(error?.response?.data?.errors ?? {}).flat()[0] ??
  error?.response?.data?.message ??
  toApiError(error)?.error?.message ??
  'No pude obtener la respuesta en este momento.'

const toUsage = (usage) => (usage ? { used: usage.used, limit: usage.limit, resetsAt: usage.resets_at } : null)

const toLinks = (links) =>
  (links ?? []).map((link) => ({
    type: link.type,
    kind: link.kind,
    label: link.label,
    reference: link.reference,
    fileName: link.file_name,
    url: link.url,
    error: link.error,
  }))

/**
 * Aclaración que pide Blessi (nivel 2, guía sección 18): `{intro, questions: [{question, chip, multiple, default, options}]}`
 * se convierte al mismo `flow` de la tarjeta de preguntas: un paso `choice` por pregunta (q0, q1…) cuyas opciones valen
 * su posición. Las posiciones van como texto ("0", "1"…), igual que en la web, para que la opción 0 cuente como
 * respuesta por defecto (la tarjeta descarta valores vacíos).
 */
const toFlow = (clarification) => ({
  intro: clarification.intro,
  template: `Respondo tus preguntas:\n${clarification.questions.map((question, index) => `- ${question.question} {q${index}}`).join('\n')}`,
  variants: [],
  steps: clarification.questions.map((question, index) => ({
    key: `q${index}`,
    type: 'choice',
    chip: question.chip,
    label: question.chip,
    question: question.question,
    multiple: !!question.multiple,
    default: question.multiple ? [String(question.default)] : String(question.default),
    options: question.options.map((option, position) => ({
      value: String(position),
      label: option.label,
      text: option.label,
      description: option.description ?? undefined,
      recommended: position === question.default,
    })),
  })),
})

// El mensaje de Blessi con aclaración se muestra como tarjeta de preguntas debajo de su burbuja (activa al llegar)
const toQuestions = (clarification, base) => ({ ...base, type: 'questions', clarification: true, title: 'Aclaración', flow: toFlow(clarification), state: 'active' })

/**
 * Tarjeta de acción de Blessi (guía sección 6.2: aprobar o rechazar un traslado). Blessi solo la propone; la persona la
 * confirma o cancela. Aquí se concentra el paso de los nombres de la API a los de la app. `messageId`: el mensaje de
 * Blessi que la trae (se usa en las rutas de confirmar y cancelar). Los ids internos no se muestran.
 */
const toAction = (action, messageId) =>
  action
    ? {
        ticket: action.ticket,
        action: action.action,
        kind: action.kind,
        title: action.title,
        confirmLabel: action.confirm_label,
        status: action.status,
        expiresAt: action.expires_at ?? null,
        reference: action.reference ?? null,
        from: action.from ?? null,
        to: action.to ?? null,
        sizes: (action.sizes ?? []).map((size) => ({ sizeId: size.size_id, name: size.name, sent: Number(size.sent ?? 0), accepted: size.accepted == null ? null : Number(size.accepted) })),
        observation: action.observation ?? null,
        observationRequired: !!action.observation_required,
        summary: action.summary ?? [],
        detail: action.detail ?? null,
        target: action.target ?? null,
        units: action.units ?? null,
        showCurve: action.show_curve ?? true,
        lot: action.lot ?? null,
        editable: action.editable ?? [],
        result: action.result ?? null,
        messageId,
      }
    : null

// Las tarjetas de un mensaje: la lista (varios lotes) o, en mensajes anteriores a las listas, la tarjeta única
const toActions = (list, single, messageId) => (list?.length ? list : single ? [single] : []).map((action) => toAction(action, messageId))

// Aclaración respondida: cada pregunta con lo elegido (`options` son posiciones) o con lo que la persona escribió
const answersSummary = (flow, answers) =>
  flow.steps.map((step, position) => {
    const answer = answers.find((item) => item.question === position)
    const picked = (answer?.options ?? []).map((option) => step.options.find((item) => item.value === String(option))?.label).filter(Boolean)
    return { label: step.question, value: answer?.text || picked.join(', ') }
  })

const resetLabel = (value) => new Date(value).toLocaleString('es-CO', { weekday: 'long', hour: 'numeric', minute: '2-digit' })

// Esperas en curso por respuesta: detener una respuesta la termina como cancelada sin esperar al servidor
const waiters = new Map()

const waitForRun = (runId, channelName) =>
  new Promise((resolve) => {
    let done = false
    let channel = null
    let poll = null
    let giveUp = null

    const finish = (run) => {
      if (done) return
      done = true
      waiters.delete(runId)
      clearInterval(poll)
      clearTimeout(giveUp)
      channel?.stopListening(REPLY_EVENT, onEvent)
      resolve(run)
    }

    const fetchRun = async () => {
      try {
        const response = await api.get(`/assistant/chat/runs/${runId}`)
        const run = response.data.data
        if (run.status === 'done' || run.status === 'failed' || run.status === 'cancelled') finish(run)
      } catch (error) {
        if (error.response?.status === 404) finish({ status: 'failed', error: { message: failureMessage(error) } })
      }
    }

    function onEvent(event) {
      if (event?.run_id === runId) fetchRun()
    }

    try {
      channel = connectEcho()?.private(channelName) ?? null
      channel?.listen(REPLY_EVENT, onEvent)
    } catch {
      channel = null
    }
    waiters.set(runId, finish)
    poll = setInterval(fetchRun, POLL_MS)
    giveUp = setTimeout(() => finish({ status: 'failed', error: { message: 'Blessi tardó demasiado en responder. Intenta de nuevo.' } }), GIVE_UP_MS)
  })

const errorReply = (message, text, files, context, clarificationReply, clarificationAnswers = null) => ({
  message: { id: `a-${Date.now()}`, role: 'assistant', type: 'error', text: message, retryText: text, retryFiles: files, retryContext: context, retryClarification: clarificationReply, retryAnswers: clarificationAnswers },
  usage: null,
})

// Con adjuntos va multipart (images[] y files[]); sin adjuntos, JSON. El contexto son los datos ocultos de la tarjeta de preguntas.
// `clarification_reply`: la respuesta a una aclaración de Blessi (no cuenta en el límite diario; el servidor lo comprueba).
// `clarification_answers`: lo elegido en esa aclaración, pregunta por pregunta ({ question, options: posiciones, text }).
const buildBody = (conversationId, text, model, files, context, clarificationReply, clarificationAnswers) => {
  if (!files.length) {
    return {
      conversation_id: conversationId == null ? null : String(conversationId),
      message: text,
      model: model ?? null,
      ...(context ? { context } : {}),
      ...(clarificationReply ? { clarification_reply: true } : {}),
      ...(clarificationAnswers ? { clarification_answers: clarificationAnswers } : {}),
    }
  }
  const body = new FormData()
  if (conversationId != null) body.append('conversation_id', String(conversationId))
  if (text) body.append('message', text)
  if (model) body.append('model', model)
  if (context) body.append('context', context)
  if (clarificationReply) body.append('clarification_reply', '1')
  if (clarificationAnswers) body.append('clarification_answers', JSON.stringify(clarificationAnswers))
  files.forEach(({ file, kind }) => body.append(kind === 'image' ? 'images[]' : 'files[]', file))
  return body
}

/**
 * `onQueued({ runId })` avisa cuando el servidor recibió el mensaje (así se puede detener la respuesta). Si la respuesta se
 * detuvo, devuelve `{ cancelled: true, conversationId }` y no hay mensaje de Blessi.
 */
const sendMessage = async (conversationId, text, model, files = [], context = null, clarificationReply = false, clarificationAnswers = null, onQueued = null) => {
  try {
    const queued = await api.post('/assistant/chat/messages', buildBody(conversationId, text, model, files, context, clarificationReply, clarificationAnswers), files.length ? { ...MULTIPART, timeout: 90000 } : undefined)
    const { run_id: runId, channel, conversation_id: newConversationId } = queued.data.data
    onQueued?.({ runId })
    const run = await waitForRun(runId, channel)

    if (run.status === 'cancelled') return { cancelled: true, conversationId: newConversationId }
    if (run.status === 'failed') return errorReply(run.error?.message ?? 'No pude obtener la respuesta en este momento.', text, files, context, clarificationReply, clarificationAnswers)

    const reply = {
      id: `a-${Date.now()}`,
      role: 'assistant',
      type: run.reply.type,
      text: run.reply.text?.trim() || EMPTY_REPLY,
      messageId: run.reply.message_id,
      tables: run.reply.tables ?? [],
      links: toLinks(run.reply.links),
      action: toAction(run.reply.action, run.reply.message_id),
      actions: toActions(run.reply.actions, run.reply.action, run.reply.message_id),
      actionFailures: run.reply.action_failures ?? [],
    }

    return {
      message: run.reply.clarification ? toQuestions(run.reply.clarification, reply) : reply,
      conversationId: newConversationId,
      usage: toUsage(run.usage),
    }
  } catch (error) {
    const limit = error.response?.status === 429 ? error.response.data?.data : null
    if (limit?.reply?.type === 'limit') {
      return {
        message: { id: `a-${Date.now()}`, role: 'assistant', type: 'limit', text: limit.reply.text, resetAt: resetLabel(limit.reply.resets_at) },
        usage: toUsage(limit.usage),
      }
    }
    return errorReply(failureMessage(error), text, files, context, clarificationReply, clarificationAnswers)
  }
}

const listConversations = async () => {
  try {
    const response = await api.get('/assistant/chat/conversations', { params: { per_page: 30 } })
    return response.data.data.conversations.map(({ id, title, updated_at: updatedAt }) => ({ id, title, updatedAt }))
  } catch {
    return []
  }
}

const getConversation = async (id) => {
  try {
    const response = await api.get(`/assistant/chat/conversations/${id}`, { params: { per_page: 200 } })
    const { messages } = response.data.data
    const list = messages
      .map((message) => {
        const base = {
          id: message.id,
          role: message.role,
          type: 'text',
          text: message.text,
          messageId: message.id,
          createdAt: message.created_at,
          attachments: (message.attachments ?? []).map(({ name, kind, available, available_until: availableUntil }, index) => ({
            name,
            kind,
            messageId: message.id,
            index,
            available,
            availableUntil,
          })),
          tables: message.tables ?? [],
          links: toLinks(message.links),
          action: toAction(message.action, message.id),
          actions: toActions(message.actions, message.action, message.id),
          actionFailures: message.action_failures ?? [],
          clarificationAnswers: message.clarification_answers ?? null,
        }
        return message.clarification ? toQuestions(message.clarification, base) : base
      })
    // La respuesta a una aclaración no se dibuja como burbuja: lo elegido queda dentro de la tarjeta de preguntas
    return list
      .map((message, index) => {
        if (message.role === 'user' && message.clarificationAnswers?.length) return { ...message, hidden: true }
        const reply = list[index + 1]
        if (message.type === 'questions' && message.clarification && reply?.role === 'user' && reply.clarificationAnswers?.length) {
          return { ...message, state: 'answered', summary: answersSummary(message.flow, reply.clarificationAnswers) }
        }
        return message
      })
      // La aclaración solo sigue activa si es el último mensaje; si ya hay mensajes después, queda colapsada con sus preguntas
      .map((message, index, all) =>
        message.type === 'questions' && message.state !== 'answered' && index !== all.length - 1 ? { ...message, state: 'answered', summary: message.flow.steps.map((step) => ({ label: step.question, value: '' })) } : message,
      )
  } catch (error) {
    throw toApiError(error)
  }
}

const getTable = async (messageId, index) => {
  try {
    const response = await api.get(`/assistant/chat/messages/${messageId}/tables/${index}`)
    const table = response.data.data
    return {
      table: {
        columns: table.columns,
        groups: table.groups ?? [],
        rows: table.rows,
        total: table.total,
        truncated: table.truncated,
        originalTotal: table.original_total,
        answeredAt: table.answered_at,
        refreshed: table.refreshed,
      },
    }
  } catch (error) {
    return { error: failureMessage(error) }
  }
}

const getSuggestions = async () => {
  try {
    const response = await api.get('/assistant/chat/suggestions')
    return response.data.data.suggestions
  } catch {
    return null
  }
}

const getUsage = async () => {
  try {
    const response = await api.get('/assistant/chat/usage/me')
    return toUsage(response.data.data)
  } catch {
    return { used: 0, limit: 0 }
  }
}

/**
 * Detiene una respuesta en curso (POST /runs/{run_id}/cancel). Devuelve el estado que dice el servidor ('cancelled' si se
 * detuvo; otro si la respuesta ya había terminado) o null si no se pudo pedir. Nada de ese turno queda en el historial.
 */
const cancelRun = async (runId) => {
  try {
    const response = await api.post(`/assistant/chat/runs/${runId}/cancel`, {})
    const { status } = response.data.data
    if (status === 'cancelled') waiters.get(runId)?.({ status: 'cancelled' })
    return status
  } catch {
    return null
  }
}

/**
 * Confirma o cancela la tarjeta de acción (`decision`: 'confirm' | 'cancel'). Cancelar solo manda el ticket; confirmar
 * manda además las cantidades (al aprobar) y la observación. 200 devuelve la tarjeta ya en su estado final; con 422 el
 * ticket no se gasta y se lanza `{ message, errors }` (errors.observation, errors.quantities, errors.ticket) para
 * mostrarlos junto a su campo. Confirmar o cancelar no cuenta en el límite diario.
 */
const resolveAction = async (messageId, decision, { ticket, quantities, observation } = {}) => {
  const body = decision === 'confirm' ? { ticket, ...(quantities ? { quantities } : {}), ...(observation ? { observation } : {}) } : { ticket }
  try {
    const response = await api.post(`/assistant/chat/messages/${messageId}/action/${decision}`, body)
    return toAction(response.data.data, messageId)
  } catch (error) {
    const data = toApiError(error)
    throw { message: data?.message ?? data?.error?.message ?? failureMessage(error), errors: error.response?.status === 422 ? (data?.errors ?? {}) : null }
  }
}

const EXTENSION = { image: 'webp', pdf: 'pdf', excel: 'xlsx' }

/**
 * Descarga un adjunto ya enviado (GET /messages/{id}/attachments/{index}, solo con el token: no hay dirección pública) al
 * caché del teléfono y devuelve su ruta para verlo. Lanza { message } si ya se borró (se guardan 7 días).
 */
const getAttachment = async (attachment) => {
  const folder = new Directory(Paths.cache, 'kanri-adjuntos')
  folder.create({ idempotent: true, intermediates: true })
  const name = String(attachment.name ?? 'adjunto').replace(/[^\w.-]+/g, '-')
  const hasExtension = /\.\w{2,4}$/.test(name)
  const destination = new File(folder, `${attachment.messageId}-${attachment.index}-${hasExtension ? name : `${name}.${EXTENSION[attachment.kind] ?? 'bin'}`}`)
  try {
    const file = await File.downloadFileAsync(`${API_URL}/assistant/chat/messages/${attachment.messageId}/attachments/${attachment.index}`, destination, {
      idempotent: true,
      headers: { Authorization: `Bearer ${getToken()}`, 'X-Kanri-Client': 'mobile' },
    })
    return file.uri
  } catch {
    throw { message: 'Este archivo ya no se puede ver.' }
  }
}

const AssistantChatService = { listConversations, getConversation, getAttachment, getUsage, getSuggestions, getTable, sendMessage, cancelRun, resolveAction }

export default AssistantChatService
