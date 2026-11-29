import { useState } from 'react'
import { Image, Modal, Pressable, Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'

/**
 * Acciones de una foto de la ficha (InformationTransformation.js de la web): "Ampliar" abre la imagen a pantalla
 * completa (la lupa de la web) y "Quitar foto cargada" vuelve a la foto original de la ficha (solo si se eligió una
 * nueva).
 */
const makeStyles = (t) => ({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: -8, marginBottom: 14 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: 12, borderRadius: 999, backgroundColor: t.surfaceAlt },
  actionText: { fontFamily: font.poppinsSemi, fontSize: 12, color: t.textEmphasis },
  danger: { color: t.danger },
  backdrop: { flex: 1, backgroundColor: t.overlay, alignItems: 'center', justifyContent: 'center', padding: 20 },
  image: { width: '100%', height: '85%' },
  close: { position: 'absolute', top: 44, right: 20, width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: t.glass },
})

const PhotoActions = ({ uri, canRevert, onRevert }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const [zoom, setZoom] = useState(false)
  if (!uri && !canRevert) return null
  return (
    <View style={styles.row}>
      {uri ? (
        <Pressable style={styles.action} onPress={() => setZoom(true)} hitSlop={6}>
          <Feather name="zoom-in" size={15} color={theme.textEmphasis} />
          <Text style={styles.actionText}>Ampliar</Text>
        </Pressable>
      ) : null}
      {canRevert ? (
        <Pressable style={styles.action} onPress={onRevert} hitSlop={6}>
          <Feather name="x-circle" size={15} color={theme.danger} />
          <Text style={[styles.actionText, styles.danger]}>Quitar foto cargada</Text>
        </Pressable>
      ) : null}
      <Modal visible={zoom} transparent animationType="fade" onRequestClose={() => setZoom(false)}>
        <Pressable style={styles.backdrop} onPress={() => setZoom(false)}>
          {uri ? <Image source={{ uri }} style={styles.image} resizeMode="contain" resizeMethod="resize" /> : null}
          <Pressable style={styles.close} onPress={() => setZoom(false)} hitSlop={8}>
            <Feather name="x" size={20} color={theme.textEmphasis} />
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  )
}

export default PhotoActions
