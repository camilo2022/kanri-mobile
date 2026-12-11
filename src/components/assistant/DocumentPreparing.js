import { Modal, Text, View } from 'react-native'
import { useStyles } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { radius } from '../../theme/layout'
import AssistantAvatar from './AssistantAvatar'

/**
 * «Blessi trabajando» (guía del chat sección 20): mientras el servidor genera un PDF, en vez de un spinner se ve a Blessi
 * pensando (150 px, centrada) con «Blessi está preparando tu documento…» debajo. Sin puntos ni spinner: el avatar ya
 * se mueve. Solo se muestra mientras dura la descarga; quien lo usa lo cierra antes de abrir la hoja del sistema.
 */
// Lo que tarda el Modal en desvanecerse; hay que esperarlo antes de abrir la hoja del sistema (en iOS no se puede
// presentar la hoja mientras el Modal sigue en pantalla)
export const PREPARING_FADE_MS = 350

const makeStyles = (t) => ({
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: t.overlay },
  card: { alignItems: 'center', gap: 14, paddingTop: 22, paddingBottom: 22, paddingHorizontal: 28, borderRadius: radius.card, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border },
  text: { fontFamily: font.interSemi, fontSize: 14, color: t.textMuted, textAlign: 'center' },
})

// Atrás (Android) no cierra el aviso: se quita solo al terminar o fallar la descarga
const ignore = () => {}

const DocumentPreparing = ({ visible }) => {
  const styles = useStyles(makeStyles)
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={ignore} statusBarTranslucent>
      <View style={styles.backdrop}>
        <View style={styles.card} accessible accessibilityRole="progressbar" accessibilityLabel="Blessi está preparando tu documento">
          <AssistantAvatar state="think" size={150} idleWave={false} decorative />
          <Text style={styles.text}>Blessi está preparando tu documento…</Text>
        </View>
      </View>
    </Modal>
  )
}

export default DocumentPreparing
