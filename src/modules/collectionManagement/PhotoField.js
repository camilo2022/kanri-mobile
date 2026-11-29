import { useState } from 'react'
import { Image, Modal, Pressable, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import * as ImagePicker from 'expo-image-picker'
import Feather from '@expo/vector-icons/Feather'
import { useToast } from '../../context/ToastContext'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { FieldLabel } from '../../components/forms'

/**
 * Foto de la ficha (delantera o trasera). Muestra la foto guardada o la nueva elegida en la galería o con la cámara;
 * al tocarla se ve en grande. Una foto nueva se guarda como { local: true, uri, mimeType, original } y se renombra al
 * guardar (`<referencia>-D` / `<referencia>-T`, lo que exige el backend). "Deshacer" vuelve a la foto anterior.
 */
const MAX_BYTES = 2048 * 1024 // el backend acepta máximo 2 MB

const makeStyles = (t) => ({
  group: { marginBottom: 16 },
  row: { flexDirection: 'row', gap: 12, alignItems: 'stretch' },
  frame: {
    width: 112,
    height: 140,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: t.border,
    backgroundColor: t.gray100,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  invalid: { borderColor: t.danger },
  image: { width: 112, height: 140 },
  newTag: { position: 'absolute', top: 6, left: 6, backgroundColor: t.navy, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  newTagText: { fontFamily: font.interBold, fontSize: 10, color: t.onBrand },
  buttons: { flex: 1, gap: 8, justifyContent: 'center' },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: t.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    minHeight: 44,
    backgroundColor: t.surface,
  },
  buttonText: { flex: 1, fontFamily: font.poppinsSemi, fontSize: 13, color: t.text },
  feedback: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  feedbackText: { flexShrink: 1, fontFamily: font.inter, fontSize: 12, color: t.danger },
  previewBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', alignItems: 'center', justifyContent: 'center' },
  previewImage: { width: '100%', height: '80%' },
  previewClose: { position: 'absolute', right: 16, width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.15)' },
  previewTitle: { position: 'absolute', left: 20, fontFamily: font.montserratBold, fontSize: 16, color: t.onBrand },
})

const PhotoField = ({ label, photo, onChange, disabled, errors = [] }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const insets = useSafeAreaInsets()
  const toast = useToast()
  const [preview, setPreview] = useState(false)
  const uri = photo?.local ? photo.uri : photo?.path

  const receive = (result) => {
    if (result.canceled || !result.assets?.length) return
    const asset = result.assets[0]
    if (asset.fileSize && asset.fileSize > MAX_BYTES) {
      toast.error('La foto pesa más de 2 MB. Elige una más liviana.')
      return
    }
    // `original` conserva la foto guardada para poder deshacer
    onChange({ local: true, uri: asset.uri, mimeType: asset.mimeType, original: photo?.local ? photo.original : photo })
  }

  const pickFromGallery = async () => {
    receive(await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.6 }))
  }

  const takePhoto = async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync()
    if (!permission.granted) {
      toast.warning('Se necesita permiso para usar la cámara')
      return
    }
    receive(await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.6 }))
  }

  return (
    <View style={styles.group}>
      <FieldLabel icon="image" label={label} required />
      <View style={styles.row}>
        <Pressable
          style={[styles.frame, errors.length > 0 && styles.invalid]}
          onPress={() => uri && setPreview(true)}
          disabled={!uri}
          accessibilityLabel={`Ver ${label}`}
        >
          {uri ? <Image source={{ uri }} style={styles.image} resizeMode="cover" resizeMethod="resize" /> : <Feather name="image" size={30} color={theme.gray400} />}
          {photo?.local ? (
            <View style={styles.newTag}>
              <Text style={styles.newTagText}>NUEVA</Text>
            </View>
          ) : null}
        </Pressable>
        <View style={styles.buttons}>
          {disabled ? (
            <Text style={[styles.buttonText, { color: theme.textMuted }]}>{uri ? 'Toca la foto para verla en grande' : 'Sin foto'}</Text>
          ) : (
            <>
              <Pressable style={styles.button} onPress={pickFromGallery}>
                <Feather name="upload" size={16} color={theme.gray700} />
                <Text style={styles.buttonText}>{uri ? 'Cambiar foto' : 'Elegir de la galería'}</Text>
              </Pressable>
              <Pressable style={styles.button} onPress={takePhoto}>
                <Feather name="camera" size={16} color={theme.gray700} />
                <Text style={styles.buttonText}>Tomar foto</Text>
              </Pressable>
              {photo?.local ? (
                <Pressable style={styles.button} onPress={() => onChange(photo.original ?? null)}>
                  <Feather name="rotate-ccw" size={16} color={theme.gray700} />
                  <Text style={styles.buttonText}>Deshacer</Text>
                </Pressable>
              ) : null}
            </>
          )}
        </View>
      </View>
      {errors.map((message, index) => (
        <View key={index} style={styles.feedback}>
          <Feather name="alert-circle" size={13} color={theme.danger} />
          <Text style={styles.feedbackText}>{message}</Text>
        </View>
      ))}

      <Modal visible={preview} transparent animationType="fade" onRequestClose={() => setPreview(false)} statusBarTranslucent>
        <Pressable style={styles.previewBackdrop} onPress={() => setPreview(false)}>
          <Text style={[styles.previewTitle, { top: insets.top + 22 }]}>{label}</Text>
          <Pressable style={[styles.previewClose, { top: insets.top + 12 }]} onPress={() => setPreview(false)} accessibilityLabel="Cerrar">
            <Feather name="x" size={22} color={theme.onBrand} />
          </Pressable>
          {uri ? <Image source={{ uri }} style={styles.previewImage} resizeMode="contain" resizeMethod="resize" /> : null}
        </Pressable>
      </Modal>
    </View>
  )
}

export default PhotoField
