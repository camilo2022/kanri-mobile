import { useCallback, useEffect, useRef, useState } from 'react'
import { AppState, Platform } from 'react-native'
import { setAudioModeAsync } from 'expo-audio'
import { useToast } from '../context/ToastContext'
import { getItem, setItem } from '../utils/storage'

/**
 * Lectura automática de las respuestas de Blessi en voz alta (guía del chat, sección 17). Es un interruptor que se guarda
 * en el teléfono (`blessi.autoRead`, apagado por defecto): encendido, cada respuesta nueva se lee apenas llega. Solo
 * el texto, limpio (sin negritas, viñetas ni emojis) y partido en frases encadenadas, para cortarlo al instante.
 * Nunca lee tablas, botones ni archivos, y se calla con la app en segundo plano o al salir de la pantalla.
 *
 * Usa `expo-speech`; si el módulo nativo no viene en la app instalada (APK viejo), `supported` es false y el
 * interruptor no se muestra. La limpieza y el troceo son los de kanri-frontend/.../hooks/useTextToSpeech.js.
 */
let Speech = null
try {
  Speech = require('expo-speech')
} catch {
  Speech = null
}

const KEY = 'blessi.autoRead'
const SPEECH_LANG = 'es-CO'
const MISSING = 'missing' // Android sin motor de voz instalado

const MAX_CHUNK = 250
const MIN_CHUNK = 40
const LETTER = 'A-Za-zÁÉÍÓÚÑáéíóúñ'

// Los emojis no se leen; si el motor de expresiones no conoce \p{…}, se usa un rango aproximado
let EMOJI
try {
  EMOJI = new RegExp('\\p{Extended_Pictographic}', 'gu')
} catch {
  EMOJI = /[☀-➿]|\uD83C[\uDF00-\uDFFF]|\uD83D[\uDC00-\uDEFF]|\uD83E[\uDD00-\uDEFF]/g
}

const prepare = (text) =>
  text
    .replace(EMOJI, '')
    .replace(/[*_`#>]/g, '')
    .replace(/\d{1,3}(\.\d{3})+(?!\d)/g, (match) => match.replace(/\./g, '')) // 1.234 → 1234
    .replace(new RegExp(`([${LETTER}])(\\d)`, 'g'), '$1 $2') // T06 → T 06
    .replace(new RegExp(`(\\d)([${LETTER}])`, 'g'), '$1 $2')
    .replace(/^\s*[-•]\s+/gm, '')
    .replace(/([.!?:;])\s*\n+\s*/g, '$1 ')
    .replace(/\s*\n+\s*/g, '. ')
    .replace(/\s+/g, ' ')
    .trim()

const toChunks = (text) => {
  const sentences = text.match(/[^.!?;:]+[.!?;:]*/g) ?? []
  const chunks = []

  sentences.forEach((sentence) => {
    const clean = sentence.trim()
    if (!clean) return
    const last = chunks[chunks.length - 1]

    if (last && (last.length < MIN_CHUNK || clean.length < MIN_CHUNK) && last.length + clean.length < MAX_CHUNK) {
      chunks[chunks.length - 1] = `${last} ${clean}`
      return
    }

    let rest = clean
    while (rest.length > MAX_CHUNK) {
      const comma = rest.lastIndexOf(',', MAX_CHUNK)
      const space = rest.lastIndexOf(' ', MAX_CHUNK)
      const at = comma > MIN_CHUNK ? comma + 1 : space > 0 ? space : MAX_CHUNK
      chunks.push(rest.slice(0, at).trim())
      rest = rest.slice(at).trim()
    }
    if (rest) chunks.push(rest)
  })

  return chunks
}

// La mejor voz en español: primero el acento (Colombia, México, EE. UU.…) y encima la calidad (mejorada o de red)
const LANG_BONUS = { 'es-co': 24, 'es-mx': 20, 'es-us': 18, 'es-419': 16, 'es-ar': 12, 'es-es': 8 }

const scoreVoice = (voice) => {
  const lang = (voice.language || '').toLowerCase().replace('_', '-')
  if (!lang.startsWith('es')) return -1
  const label = `${voice.identifier ?? ''} ${voice.name ?? ''}`
  let score = LANG_BONUS[lang] ?? 4
  if (voice.quality === 'Enhanced' || /network|neural|natural/i.test(label)) score += 100
  if (/google/i.test(label)) score += 70
  return score
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const loadVoices = async () => {
  const read = () => Speech.getAvailableVoicesAsync().catch(() => [])
  let voices = await read()
  // En Android la lista a veces llega vacía mientras arranca el motor: se intenta una vez más
  if (!voices.length && Platform.OS === 'android') {
    await wait(1000)
    voices = await read()
  }
  if (!voices.length && Platform.OS === 'android') return MISSING
  const ranked = voices
    .map((voice) => ({ voice, score: scoreVoice(voice) }))
    .filter((item) => item.score >= 0)
    .sort((a, b) => b.score - a.score)
  return ranked[0]?.voice ?? null
}

const quietStop = () => Promise.resolve(Speech?.stop()).catch(() => {})
const isSpeaking = () => Promise.resolve(Speech?.isSpeakingAsync()).catch(() => false)
const SETTLE_MS = 250 // tras cortar una voz, el motor necesita un momento antes de aceptar la siguiente (si no, la descarta)
const guardFor = (text) => 4000 + text.length * 150 // tope por frase: si el motor nunca avisa, la lectura no se queda "hablando" para siempre

const useAutoRead = () => {
  const toast = useToast()
  const [enabled, setEnabled] = useState(false)
  const [speakingId, setSpeakingId] = useState(null)
  const enabledRef = useRef(false)
  const session = useRef(0) // cada lectura nueva o cada corte cambia la sesión; los onDone viejos se ignoran
  const voice = useRef(null) // promesa con la voz elegida (se busca una sola vez)
  const talking = useRef(false) // hay una lectura en curso: solo entonces hace falta cortarla antes de la siguiente

  const findVoice = useCallback(() => {
    if (!voice.current) voice.current = loadVoices()
    return voice.current
  }, [])

  // Sin motor de voz no se puede leer: se avisa y se apaga el interruptor
  const turnOff = useCallback(() => {
    enabledRef.current = false
    setEnabled(false)
    setItem(KEY, '0').catch(() => {})
  }, [])

  const missingVoice = useCallback(() => {
    voice.current = null // si instala la voz, al volver a encender se busca de nuevo
    turnOff()
    toast.warning('Instala la voz de Google en español')
  }, [toast, turnOff])

  const stop = useCallback(() => {
    session.current += 1
    setSpeakingId(null)
    if (talking.current) quietStop()
    talking.current = false
  }, [])

  // Lee `text` como la respuesta `id`. Reemplaza lo que estuviera sonando (no encola).
  const speak = useCallback(
    async (id, text) => {
      if (!Speech || !enabledRef.current) return
      const chunks = toChunks(prepare(String(text ?? '')))
      if (!chunks.length) return
      session.current += 1
      const mine = session.current
      // Speech.speak encola: si algo está sonando se corta primero. Si no, no se llama a stop(): la frase que se encola justo
      // después de un stop() en vacío la descarta el motor (iOS) y por eso solo se leía la primera respuesta.
      if (talking.current || (await isSpeaking())) {
        talking.current = false
        await quietStop()
        await wait(SETTLE_MS)
      }
      const found = await findVoice()
      if (mine !== session.current || !enabledRef.current) return
      if (found === MISSING) {
        missingVoice()
        return
      }
      setSpeakingId(id)
      talking.current = true
      const options = { language: found?.language ?? SPEECH_LANG, voice: found?.identifier, rate: 1.0 }
      let guard = null
      const finish = () => {
        clearTimeout(guard)
        if (mine !== session.current) return
        talking.current = false
        setSpeakingId(null)
      }
      // Frase por frase: en Android stop() puede disparar onDone, por eso cada paso revisa la sesión. onStopped cubre los
      // cortes externos (llamada entrante) y el guardián el speak que el motor rechazó sin avisar.
      const next = (index) => {
        clearTimeout(guard)
        if (mine !== session.current) return
        if (index >= chunks.length) {
          finish()
          return
        }
        guard = setTimeout(() => {
          quietStop()
          finish()
        }, guardFor(chunks[index]))
        Speech.speak(chunks[index], { ...options, onDone: () => next(index + 1), onStopped: finish, onError: finish })
      }
      next(0)
    },
    [findVoice, missingVoice],
  )

  /** Enciende o apaga el modo. Devuelve true si quedó encendido. */
  const toggle = useCallback(async () => {
    if (!Speech) return false
    if (enabledRef.current) {
      turnOff()
      stop()
      return false
    }
    enabledRef.current = true
    setEnabled(true)
    setItem(KEY, '1').catch(() => {})
    // Que suene aunque el iPhone esté en silencio: es una decisión de la persona al encender el modo
    setAudioModeAsync({ playsInSilentMode: true }).catch(() => {})
    const found = await findVoice()
    if (found === MISSING) {
      missingVoice()
      return false
    }
    return enabledRef.current
  }, [findVoice, missingVoice, stop, turnOff])

  // El estado guardado se lee al montar (se pone al responder, nunca de forma síncrona dentro del efecto)
  useEffect(() => {
    if (!Speech) return
    getItem(KEY)
      .then((saved) => {
        if (saved !== '1') return
        enabledRef.current = true
        setEnabled(true)
        setAudioModeAsync({ playsInSilentMode: true }).catch(() => {})
      })
      .catch(() => {})
  }, [])

  // Con la app en segundo plano y al salir de la pantalla se calla
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) => {
      if (next !== 'active') stop()
    })
    return () => {
      subscription.remove()
      session.current += 1
      if (talking.current) quietStop()
      talking.current = false
    }
  }, [stop])

  return { enabled, toggle, speaking: speakingId !== null, speakingId, speak, stop, supported: !!Speech }
}

export default useAutoRead
