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

const resetLabel = (value) => new Date(value).toLocaleString('es-CO', { weekday: 'long', hour: 'numeric', minute: '2-digit' })

const waitForRun = (runId, channelName) =>
  new Promise((resolve) => {
    let done = false
    let channel = null
    let poll = null
    let giveUp = null

    const finish = (run) => {
      if (done) return
      done = true
      clearInterval(poll)
      clearTimeout(giveUp)
      channel?.stopListening(REPLY_EVENT, onEvent)
      resolve(run)
    }

    const fetchRun = async () => {
      try {
        const response = await api.get(`/assistant/chat/runs/${runId}`)
        const run = response.data.data
        if (run.status === 'done' || run.status === 'failed') finish(run)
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
    poll = setInterval(fetchRun, POLL_MS)
    giveUp = setTimeout(() => finish({ status: 'failed', error: { message: 'Blessi tardó demasiado en responder. Intenta de nuevo.' } }), GIVE_UP_MS)
  })

const errorReply = (message, text, files, context) => ({
  message: { id: `a-${Date.now()}`, role: 'assistant', type: 'error', text: message, retryText: text, retryFiles: files, retryContext: context },
  usage: null,
})

// Con adjuntos va multipart (images[] y files[]); sin adjuntos, JSON. El contexto son los datos ocultos de la tarjeta de preguntas.
const buildBody = (conversationId, text, model, files, context) => {
  if (!files.length) {
    return { conversation_id: conversationId == null ? null : String(conversationId), message: text, model: model ?? null, ...(context ? { context } : {}) }
  }
  const body = new FormData()
  if (conversationId != null) body.append('conversation_id', String(conversationId))
  if (text) body.append('message', text)
  if (model) body.append('model', model)
  if (context) body.append('context', context)
  files.forEach(({ file, kind }) => body.append(kind === 'image' ? 'images[]' : 'files[]', file))
  return body
}

const sendMessage = async (conversationId, text, model, files = [], context = null) => {
  try {
    const queued = await api.post('/assistant/chat/messages', buildBody(conversationId, text, model, files, context), files.length ? { ...MULTIPART, timeout: 90000 } : undefined)
    const { run_id: runId, channel, conversation_id: newConversationId } = queued.data.data
    const run = await waitForRun(runId, channel)

    if (run.status === 'failed') return errorReply(run.error?.message ?? 'No pude obtener la respuesta en este momento.', text, files, context)

    return {
      message: {
        id: `a-${Date.now()}`,
        role: 'assistant',
        type: run.reply.type,
        text: run.reply.text?.trim() || EMPTY_REPLY,
        messageId: run.reply.message_id,
        tables: run.reply.tables ?? [],
        links: toLinks(run.reply.links),
      },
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
    return errorReply(failureMessage(error), text, files, context)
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
    return messages.map((message) => ({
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
    }))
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

const AssistantChatService = { listConversations, getConversation, getAttachment, getUsage, getSuggestions, getTable, sendMessage }

export default AssistantChatService
