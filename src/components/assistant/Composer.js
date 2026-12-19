import { useCallback, useEffect, useRef, useState } from 'react'
import { Animated, Easing, Image, ScrollView, Text, TextInput, View } from 'react-native'
import * as DocumentPicker from 'expo-document-picker'
import * as ImagePicker from 'expo-image-picker'
import Feather from '@expo/vector-icons/Feather'
import { useToast } from '../../context/ToastContext'
import useVoiceInput from '../../hooks/useVoiceInput'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { radius } from '../../theme/layout'
import ActionSheet from '../ActionSheet'
import PressableScale from '../PressableScale'
import { DOCUMENT_TYPES, MAX_ATTACHMENTS, checkAsset, fallbackName, formatSize, kindOf } from './attachments'

/**
 * Caja para escribirle a Blessi: máximo 2.000 caracteres (el tope del backend). Con el micrófono (solo en la app
 * instalada, no en Expo Go) lo que se dice aparece en la caja mientras se habla, para revisarlo y enviarlo.
 * El clip de la izquierda adjunta hasta 3 imágenes (galería o cámara), PDF o Excel/CSV, solo con Sonnet; se validan
 * aquí (tipo, peso y cupo) y el error sale en una línea roja sobre la caja. `onSend(texto, adjuntos)`.
 */
const HAIKU_ATTACH = 'Con Haiku no puedes adjuntar imágenes ni archivos. Elige Sonnet para que Blessi pueda analizarlos.'
const LIMIT_ERROR = `Máximo ${MAX_ATTACHMENTS} adjuntos por mensaje.`

const makeStyles = (t) => ({
  wrap: { paddingHorizontal: 12, paddingTop: 8, gap: 8, backgroundColor: t.bg },
  error: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, paddingHorizontal: 4 },
  errorText: { flex: 1, fontFamily: font.inter, fontSize: 12.5, lineHeight: 17, color: t.danger },
  strip: { gap: 8 },
  attach: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 6, paddingRight: 4, borderRadius: radius.input, borderWidth: 1, borderColor: t.border, backgroundColor: t.surface },
  thumb: { width: 44, height: 44, borderRadius: 8, backgroundColor: t.surfaceAlt },
  doc: { width: 44, height: 44, borderRadius: 8, alignItems: 'center', justifyContent: 'center', gap: 1 },
  docText: { fontFamily: font.interBold, fontSize: 10 },
  attachText: { maxWidth: 120 },
  attachName: { fontFamily: font.interSemi, fontSize: 12.5, color: t.text },
  attachSize: { fontFamily: font.inter, fontSize: 11, color: t.textMuted },
  remove: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  box: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  field: { flex: 1, flexDirection: 'row', alignItems: 'flex-end', minHeight: 48, maxHeight: 130, paddingLeft: 4, paddingRight: 16, borderRadius: 24, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border },
  clip: { width: 40, height: 46, alignItems: 'center', justifyContent: 'center' },
  clipOff: { opacity: 0.4 },
  input: { flex: 1, alignSelf: 'center', fontFamily: font.inter, fontSize: 15, color: t.text, paddingVertical: 10 },
  round: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: t.blue },
  mic: { backgroundColor: t.surface, borderWidth: 1, borderColor: t.border },
  micHalo: { position: 'absolute', width: 48, height: 48, borderRadius: 24, borderWidth: 2, borderColor: t.blue },
  bars: { flexDirection: 'row', alignItems: 'center', gap: 3, height: 22 },
  bar: { width: 3.5, height: 18, borderRadius: 2, backgroundColor: t.blue },
  sendOff: { backgroundColor: t.gray300 },
})

// Mientras escucha, el micrófono no cambia de color: late un aro azul a su alrededor y el ícono pasa a barras que se mueven con la voz
const BAR_PHASES = [0, 160, 80, 240]
const ListeningBars = () => {
  const styles = useStyles(makeStyles)
  const [bars] = useState(() => BAR_PHASES.map(() => new Animated.Value(0.3)))
  useEffect(() => {
    const loops = bars.map((value, index) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(BAR_PHASES[index]),
          Animated.timing(value, { toValue: 1, duration: 320, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
          Animated.timing(value, { toValue: 0.3, duration: 320, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        ]),
      ),
    )
    loops.forEach((loop) => loop.start())
    return () => loops.forEach((loop) => loop.stop())
  }, [bars])
  return (
    <View style={styles.bars}>
      {bars.map((value, index) => (
        <Animated.View key={BAR_PHASES[index] + index} style={[styles.bar, { transform: [{ scaleY: value }] }]} />
      ))}
    </View>
  )
}

const MicHalo = () => {
  const styles = useStyles(makeStyles)
  const [pulse] = useState(() => new Animated.Value(0))
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1300, easing: Easing.out(Easing.quad), useNativeDriver: true }))
    loop.start()
    return () => loop.stop()
  }, [pulse])
  return <Animated.View pointerEvents="none" style={[styles.micHalo, { opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0] }), transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.3] }) }] }]} />
}

const AttachmentStrip = ({ attachments, onRemove }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.strip}>
      {attachments.map((item) => {
        const tint = theme.tints[item.kind === 'excel' ? 'green' : 'red']
        return (
          <View key={item.id} style={styles.attach}>
            {item.kind === 'image' ? (
              <Image source={{ uri: item.uri }} style={styles.thumb} resizeMode="cover" />
            ) : (
              <View style={[styles.doc, { backgroundColor: tint.bg }]}>
                <Feather name={item.kind === 'excel' ? 'grid' : 'file-text'} size={16} color={tint.fg} />
                <Text style={[styles.docText, { color: tint.fg }]}>{item.kind === 'excel' ? 'XLS' : 'PDF'}</Text>
              </View>
            )}
            <View style={styles.attachText}>
              <Text style={styles.attachName} numberOfLines={1}>
                {item.name}
              </Text>
              {item.size ? <Text style={styles.attachSize}>{formatSize(item.size)}</Text> : null}
            </View>
            <PressableScale scaleTo={0.9} style={styles.remove} onPress={() => onRemove(item.id)} accessibilityRole="button" accessibilityLabel={`Quitar ${item.name}`}>
              <Feather name="x" size={16} color={theme.gray500} />
            </PressableScale>
          </View>
        )
      })}
    </ScrollView>
  )
}

const Composer = ({ onSend, onStop, draft, disabled, canAttach = true, placeholder = 'Escríbele a Blessi…' }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const toast = useToast()
  const [text, setText] = useState('')
  const [attachments, setAttachments] = useState([])
  const [error, setError] = useState('')
  const [sheet, setSheet] = useState(false)
  // Al detener una respuesta, lo que se había enviado vuelve a la caja para poder corregirlo o enviarlo otra vez
  const [shownDraft, setShownDraft] = useState(null)
  if (draft && draft !== shownDraft) {
    setShownDraft(draft)
    setText(draft.text.slice(0, 2000))
  }
  const base = useRef('') // lo escrito antes de empezar a dictar; lo dictado se agrega detrás

  const sent = useRef(false) // se envió mientras se dictaba: lo que el reconocedor aún entregue ya no se escribe en la caja
  const onResult = useCallback((heard) => {
    if (sent.current) return
    setText(`${base.current}${base.current ? ' ' : ''}${heard}`.slice(0, 2000))
  }, [])
  const onError = useCallback((message) => toast.error(message), [toast])
  const voice = useVoiceInput({ onResult, onError })

  const blocked = attachments.length > 0 && !canAttach
  const room = MAX_ATTACHMENTS - attachments.length
  const ready = (text.trim().length > 0 || attachments.length > 0) && !disabled && !blocked

  const submit = () => {
    if (!ready) return
    sent.current = true
    if (voice.listening) voice.abort()
    onSend(text, attachments)
    setText('')
    setAttachments([])
    setError('')
  }
  const toggleMic = () => {
    if (voice.listening) {
      voice.stop()
      return
    }
    base.current = text.trim()
    sent.current = false
    voice.start()
  }

  // Valida lo elegido (tipo, peso, tamaño y cupo); los errores repetidos se muestran una sola vez
  const addAssets = (assets) => {
    if (!assets.length) return
    const errors = []
    const accepted = []
    let left = room
    assets.forEach((asset) => {
      const problem = checkAsset(asset)
      if (problem) errors.push(problem)
      else if (left <= 0) errors.push(LIMIT_ERROR)
      else {
        accepted.push({ ...asset, id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, kind: kindOf(asset) })
        left -= 1
      }
    })
    setError([...new Set(errors)].join(' '))
    if (accepted.length) setAttachments((current) => [...current, ...accepted].slice(0, MAX_ATTACHMENTS))
  }

  const fromImages = (result) => {
    if (result.canceled || !result.assets?.length) return
    addAssets(
      result.assets.map((asset, index) => {
        const type = asset.mimeType ?? 'image/jpeg'
        return { uri: asset.uri, name: asset.fileName || fallbackName(type, index), size: asset.fileSize ?? 0, type, width: asset.width, height: asset.height }
      }),
    )
  }

  const pickImages = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync()
    if (!permission.granted) {
      toast.error('Permite el acceso a tus fotos para elegir una imagen')
      return
    }
    try {
      fromImages(await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: room > 1, selectionLimit: room, quality: 0.7 }))
    } catch {
      toast.error('No se pudo abrir la galería')
    }
  }

  const takePhoto = async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync()
    if (!permission.granted) {
      toast.error('Permite el acceso a la cámara para tomar la foto')
      return
    }
    try {
      fromImages(await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.7 }))
    } catch {
      toast.error('No se pudo abrir la cámara')
    }
  }

  const pickFiles = async () => {
    let result
    try {
      result = await DocumentPicker.getDocumentAsync({ type: DOCUMENT_TYPES, copyToCacheDirectory: true, multiple: room > 1 })
    } catch {
      toast.error('No se pudo abrir el selector de archivos')
      return
    }
    if (result.canceled || !result.assets?.length) return
    addAssets(result.assets.map((asset) => ({ uri: asset.uri, name: asset.name, size: asset.size ?? 0, type: asset.mimeType ?? '' })))
  }

  const onClip = () => {
    if (!canAttach) {
      toast.warning(HAIKU_ATTACH)
      return
    }
    if (room <= 0) {
      setError(LIMIT_ERROR)
      return
    }
    setSheet(true)
  }

  const remove = (id) => {
    setAttachments((current) => current.filter((item) => item.id !== id))
    setError('')
  }

  const errors = [blocked ? 'Con Haiku no puedes enviar adjuntos. Elige Sonnet o quítalos.' : '', error].filter(Boolean)

  return (
    <View style={styles.wrap}>
      {errors.map((message) => (
        <View key={message} style={styles.error}>
          <Feather name="alert-circle" size={13} color={theme.danger} style={{ marginTop: 2 }} />
          <Text style={styles.errorText}>{message}</Text>
        </View>
      ))}
      {attachments.length > 0 ? <AttachmentStrip attachments={attachments} onRemove={remove} /> : null}
      <View style={styles.box}>
        <View style={styles.field}>
          <PressableScale scaleTo={0.9} style={[styles.clip, !canAttach && styles.clipOff]} disabled={disabled} onPress={onClip} accessibilityRole="button" accessibilityLabel={canAttach ? 'Adjuntar imagen o archivo' : 'Adjuntar (elige Sonnet)'}>
            <Feather name="paperclip" size={19} color={theme.gray500} />
          </PressableScale>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder={voice.listening ? 'Escuchando… habla ahora' : placeholder}
            placeholderTextColor={theme.gray400}
            style={styles.input}
            multiline
            maxLength={2000}
            editable={!disabled}
          />
        </View>
        {voice.supported ? (
          <View>
            {voice.listening ? <MicHalo /> : null}
            <PressableScale scaleTo={0.92} style={[styles.round, styles.mic]} disabled={disabled} onPress={toggleMic} accessibilityRole="button" accessibilityLabel={voice.listening ? 'Dejar de escuchar' : 'Hablarle a Blessi'}>
              {voice.listening ? <ListeningBars /> : <Feather name="mic" size={20} color={theme.blue} />}
            </PressableScale>
          </View>
        ) : null}
        {disabled && onStop ? (
          <PressableScale scaleTo={0.92} style={styles.round} onPress={onStop} accessibilityRole="button" accessibilityLabel="Detener la respuesta">
            <Feather name="square" size={18} color={theme.onBrand} />
          </PressableScale>
        ) : (
          <PressableScale scaleTo={0.92} style={[styles.round, !ready && styles.sendOff]} disabled={!ready} onPress={submit} accessibilityRole="button" accessibilityLabel="Enviar">
            <Feather name="send" size={20} color={theme.onBrand} />
          </PressableScale>
        )}
      </View>
      <ActionSheet
        visible={sheet}
        onClose={() => setSheet(false)}
        title="Adjuntar"
        subtitle={`Hasta ${MAX_ATTACHMENTS} por mensaje · imágenes, PDF o Excel`}
        actions={[
          { icon: 'image', label: 'Cargar imagen', onPress: pickImages },
          { icon: 'camera', label: 'Tomar foto', onPress: takePhoto },
          { icon: 'file-text', label: 'Cargar archivo', onPress: pickFiles },
        ]}
      />
    </View>
  )
}

export default Composer
