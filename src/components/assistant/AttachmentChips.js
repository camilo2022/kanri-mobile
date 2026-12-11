import { useState } from 'react'
import { ActivityIndicator, Text, View } from 'react-native'
import * as Sharing from 'expo-sharing'
import Feather from '@expo/vector-icons/Feather'
import { useToast } from '../../context/ToastContext'
import AssistantChatService from '../../services/assistantChat.service'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { radius } from '../../theme/layout'
import PressableScale from '../PressableScale'
import { formatSize, shareMimeOf } from './attachments'
import ImageViewer from './ImageViewer'

/**
 * Adjuntos enviados, debajo de la burbuja (AssistantAttachments de la web): un rectángulo compacto por archivo con el
 * ícono del tipo (imagen azul, PDF rojo, Excel verde), el nombre, el tamaño y el ícono de abrir. Los recién enviados
 * se abren desde la copia del teléfono; los del historial se descargan con el token (se guardan 7 días). La imagen se
 * ve en el visor y el PDF o el Excel se abren con la hoja del sistema. Vencido: sin ícono de abrir y «Ya no se puede ver».
 */
const KINDS = {
  image: { icon: 'image', tint: 'blue' },
  pdf: { icon: 'file-text', tint: 'red' },
  excel: { icon: 'grid', tint: 'green' },
}

const makeStyles = (t) => ({
  list: { gap: 6, marginTop: 6 },
  listMine: { alignItems: 'flex-end' },
  item: { maxWidth: '100%', gap: 3 },
  itemMine: { alignItems: 'flex-end' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, paddingVertical: 6, paddingLeft: 6, paddingRight: 12, borderRadius: radius.input, borderWidth: 1, borderColor: t.border, backgroundColor: t.surface, maxWidth: '100%' },
  kind: { width: 32, height: 32, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  text: { flexShrink: 1 },
  name: { fontFamily: font.interSemi, fontSize: 13, color: t.text },
  size: { fontFamily: font.inter, fontSize: 11.5, color: t.textMuted },
  note: { fontFamily: font.inter, fontSize: 11.5, color: t.textMuted },
})

const SentAttachment = ({ attachment, mine }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const toast = useToast()
  const [uri, setUri] = useState(attachment.uri ?? null)
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  const [viewing, setViewing] = useState(false)
  const kind = KINDS[attachment.kind] ?? KINDS.image
  const tint = theme.tints[kind.tint]
  const viewable = !failed && (!!attachment.uri || attachment.available)

  const show = async (target) => {
    if (attachment.kind === 'image') {
      setViewing(true)
      return
    }
    try {
      if (!(await Sharing.isAvailableAsync())) {
        toast.error('Este dispositivo no permite abrir el archivo.')
        return
      }
      const pdf = attachment.kind === 'pdf'
      await Sharing.shareAsync(target, { mimeType: shareMimeOf(attachment.name, attachment.kind), dialogTitle: attachment.name, ...(pdf ? { UTI: 'com.adobe.pdf' } : {}) })
    } catch {
      toast.error('No se pudo abrir el archivo.')
    }
  }

  const open = async () => {
    if (uri) {
      await show(uri)
      return
    }
    setLoading(true)
    let local = null
    try {
      local = await AssistantChatService.getAttachment(attachment)
    } catch (error) {
      setFailed(true)
      toast.error(error?.message ?? 'Este archivo ya no se puede ver.')
    }
    setLoading(false)
    if (!local) return
    setUri(local)
    await show(local)
  }

  return (
    <View style={[styles.item, mine && styles.itemMine]}>
      <PressableScale scaleTo={0.97} style={styles.chip} disabled={!viewable || loading} onPress={open} accessibilityRole="button" accessibilityLabel={viewable ? `Abrir ${attachment.name}` : attachment.name}>
        <View style={[styles.kind, { backgroundColor: tint.bg }]}>
          <Feather name={kind.icon} size={17} color={tint.fg} />
        </View>
        <View style={styles.text}>
          <Text style={styles.name} numberOfLines={1}>
            {attachment.name}
          </Text>
          {attachment.size ? <Text style={styles.size}>{formatSize(attachment.size)}</Text> : null}
        </View>
        {loading ? <ActivityIndicator size="small" color={theme.blue} /> : viewable ? <Feather name="external-link" size={15} color={theme.gray500} /> : null}
      </PressableScale>
      {!viewable ? <Text style={styles.note}>Ya no se puede ver</Text> : null}
      {attachment.kind === 'image' ? <ImageViewer uri={uri} visible={viewing} onClose={() => setViewing(false)} /> : null}
    </View>
  )
}

const AttachmentChips = ({ attachments, mine }) => {
  const styles = useStyles(makeStyles)
  return (
    <View style={[styles.list, mine && styles.listMine]}>
      {attachments.map((attachment, index) => (
        <SentAttachment key={`${attachment.name}-${index}`} attachment={attachment} mine={mine} />
      ))}
    </View>
  )
}

export default AttachmentChips
