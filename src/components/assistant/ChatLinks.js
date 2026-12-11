import { useState } from 'react'
import { ActivityIndicator, Image, Pressable, Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { radius } from '../../theme/layout'
import PressableScale from '../PressableScale'
import useOpenPdf from '../../hooks/useOpenPdf'
import ImageViewer from './ImageViewer'

/**
 * Botones de PDF y fotos que acompañan una respuesta (AssistantLinks de la web). Los PDF se descargan y se abren con la
 * hoja del sistema (igual que los demás PDF de la app); la foto se ve pequeña y al tocarla se abre completa.
 * Las direcciones vencen a los 30 minutos: nunca se guardan, el servidor manda nuevas al abrir la conversación.
 */
const makeStyles = (t) => ({
  list: { gap: 8, marginTop: 8 },
  pdf: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 14, minHeight: 44, borderRadius: radius.chip, borderWidth: 1, borderColor: t.blue, backgroundColor: t.tints.blue.bg, alignSelf: 'flex-start', maxWidth: '100%' },
  pdfText: { flexShrink: 1, fontFamily: font.poppinsSemi, fontSize: 13, color: t.blue },
  missing: { fontFamily: font.inter, fontSize: 12.5, color: t.textMuted },
  photo: { width: 220, height: 260, borderRadius: radius.card, backgroundColor: t.surfaceAlt },
  caption: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: 4 },
})

const PdfButton = ({ link }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const openPdf = useOpenPdf()
  const [loading, setLoading] = useState(false)
  const onPress = async () => {
    setLoading(true)
    await openPdf(link.url)
    setLoading(false)
  }
  return (
    <PressableScale scaleTo={0.97} style={styles.pdf} disabled={loading} onPress={onPress} accessibilityRole="button" accessibilityLabel={`${link.label} ${link.reference}`}>
      {loading ? <ActivityIndicator size="small" color={theme.blue} /> : <Feather name="file-text" size={18} color={theme.blue} />}
      <Text style={styles.pdfText} numberOfLines={2}>
        {link.label} {link.reference}
      </Text>
      {!loading ? <Feather name="download" size={16} color={theme.blue} /> : null}
    </PressableScale>
  )
}

const Photo = ({ link }) => {
  const styles = useStyles(makeStyles)
  const [failed, setFailed] = useState(false)
  const [open, setOpen] = useState(false)
  if (failed) {
    return (
      <Text style={styles.missing}>
        No se pudo cargar la {link.label.toLowerCase()} de {link.reference}.
      </Text>
    )
  }
  return (
    <View>
      <Pressable onPress={() => setOpen(true)} accessibilityRole="imagebutton" accessibilityLabel={`${link.label} ${link.reference}`}>
        <Image source={{ uri: link.url }} style={styles.photo} resizeMode="cover" onError={() => setFailed(true)} />
      </Pressable>
      <Text style={styles.caption}>
        {link.label} · {link.reference}
      </Text>
      <ImageViewer uri={link.url} visible={open} onClose={() => setOpen(false)} />
    </View>
  )
}

const ChatLinks = ({ links }) => {
  const styles = useStyles(makeStyles)
  return (
    <View style={styles.list}>
      {links.map((link) => {
        const key = `${link.type}-${link.reference}-${link.kind}`
        if (!link.url) {
          return (
            <Text key={key} style={styles.missing}>
              {link.label} {link.reference}: {link.error}
            </Text>
          )
        }
        return link.kind === 'photo' ? <Photo key={key} link={link} /> : <PdfButton key={key} link={link} />
      })}
    </View>
  )
}

export default ChatLinks
