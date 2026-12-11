import { Image, Modal, Pressable, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useStyles } from '../../theme/ThemeContext'

/**
 * Visor de una imagen a pantalla completa sobre fondo oscuro, con la X para cerrar. Lo usan las fotos de las respuestas
 * (ChatLinks) y las imágenes adjuntas (AttachmentChips).
 */
const makeStyles = () => ({
  viewer: { flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', alignItems: 'center', justifyContent: 'center' },
  viewerImage: { width: '100%', height: '85%' },
  close: { position: 'absolute', top: 44, right: 20, width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
})

const ImageViewer = ({ uri, visible, onClose }) => {
  const styles = useStyles(makeStyles)
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.viewer}>
        {uri ? <Image source={{ uri }} style={styles.viewerImage} resizeMode="contain" /> : null}
        <Pressable style={styles.close} onPress={onClose} accessibilityRole="button" accessibilityLabel="Cerrar">
          <Feather name="x" size={22} color="#ffffff" />
        </Pressable>
      </View>
    </Modal>
  )
}

export default ImageViewer
