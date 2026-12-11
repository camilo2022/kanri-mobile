import { useCallback, useState } from 'react'
import { Linking } from 'react-native'

/**
 * Dictado por voz para hablarle a Blessi (equivale a kanri-frontend/.../hooks/useSpeechToText.js). La web usa la API de voz
 * del navegador; aquí se usa el reconocimiento nativo del teléfono con `expo-speech-recognition`, que va compilado en el
 * APK/IPA y en un development build pero NO existe en Expo Go: allí `supported` es false y el botón del micrófono no se
 * muestra. El texto llega en vivo (`onResult(texto)`), en español de Colombia, y en Android corta tras 10 s de silencio.
 */
let Speech = null
try {
  Speech = require('expo-speech-recognition')
} catch {
  Speech = null
}

const SPEECH_LANG = 'es-CO'
const SILENCE_MS = 10000
const useEvent = Speech ? Speech.useSpeechRecognitionEvent : () => {}

const ERRORS = {
  'not-allowed': 'No tengo permiso para usar el micrófono. Actívalo en los ajustes del teléfono.',
  'service-not-allowed': 'El reconocimiento de voz no está permitido en este teléfono.',
  'language-not-supported': 'El reconocimiento de voz en español no está disponible en este teléfono.',
  network: 'No hay conexión para reconocer la voz.',
}
const IGNORED = ['aborted', 'no-speech']

const useVoiceInput = ({ onResult, onError }) => {
  const [listening, setListening] = useState(false)

  useEvent('start', () => setListening(true))
  useEvent('end', () => setListening(false))
  useEvent('result', (event) => {
    const text = event.results?.[0]?.transcript
    if (text) onResult(text)
  })
  useEvent('error', (event) => {
    setListening(false)
    if (IGNORED.includes(event.error)) return
    onError?.(ERRORS[event.error] ?? 'No pude reconocer la voz. Inténtalo de nuevo.')
  })

  const start = useCallback(async () => {
    if (!Speech) return
    const module = Speech.ExpoSpeechRecognitionModule
    const permission = await module.requestPermissionsAsync()
    if (!permission.granted) {
      onError?.(ERRORS['not-allowed'])
      if (!permission.canAskAgain) Linking.openSettings().catch(() => {})
      return
    }
    module.start({
      lang: SPEECH_LANG,
      interimResults: true,
      continuous: true,
      androidIntentOptions: { EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS: SILENCE_MS },
    })
  }, [onError])

  const stop = useCallback(() => {
    Speech?.ExpoSpeechRecognitionModule.stop()
  }, [])

  // Corta el dictado y descarta lo que faltaba por entregar (stop() aún entrega el resultado final)
  const abort = useCallback(() => {
    Speech?.ExpoSpeechRecognitionModule.abort()
    setListening(false)
  }, [])

  return { supported: !!Speech, listening, start, stop, abort }
}

export default useVoiceInput
