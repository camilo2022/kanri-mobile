import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import * as ImagePicker from 'expo-image-picker'
import Feather from '@expo/vector-icons/Feather'
import { useToast } from '../../context/ToastContext'
import ActionSheet from '../../components/ActionSheet'
import Avatar from '../../components/Avatar'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'

/**
 * Selector de la foto de una persona (jpg o png, máximo 2 MB; el backend la valida también). Foto grande con el
 * botón de cámara encima, como en la web; al tocarla se abre una hoja para elegir de la galería o tomar la foto.
 * Entrega `{ uri, name, type }`, que es como React Native arma un archivo en FormData.
 *
 * @param {string|null} preview - dirección de la foto que se muestra (la nueva o la que ya tiene)
 * @param {string} [name] - nombre para la inicial cuando no hay foto
 * @param {boolean} [isNew] - si la vista previa es una foto recién elegida (permite descartarla)
 * @param {Function} onPick - (file | null) => void con el archivo elegido, o null para descartar la nueva
 * @param {string[]} [errors] - errores 422 del campo `photo`
 */
const MAX_BYTES = 2 * 1024 * 1024

const makeStyles = (t) => ({
  wrap: { alignItems: 'center', gap: 10 },
  frame: { width: 116, height: 116 },
  badge: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: t.navy,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: t.surface,
  },
  invalid: { borderColor: t.danger, borderWidth: 2 },
  title: { fontFamily: font.inter, fontSize: 14, color: t.gray800 },
  hint: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, textAlign: 'center' },
  error: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  errorText: { fontFamily: font.inter, fontSize: 12, color: t.danger },
})

const PhotoPicker = ({ preview, name, isNew = false, onPick, errors }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const toast = useToast()
  const [sheet, setSheet] = useState(false)
  const list = Array.isArray(errors) ? errors : errors ? [errors] : []

  const handleResult = (result) => {
    if (result.canceled || !result.assets?.length) return
    const asset = result.assets[0]
    const extension = (asset.mimeType ?? asset.uri.split('.').pop() ?? '').toLowerCase()
    const isPng = extension.includes('png')
    const isJpg = extension.includes('jpg') || extension.includes('jpeg') || extension === ''
    if (!isPng && !isJpg) {
      toast.error('La foto debe ser JPG o PNG')
      return
    }
    if (asset.fileSize && asset.fileSize > MAX_BYTES) {
      toast.error('La foto pesa más de 2 MB')
      return
    }
    onPick({
      uri: asset.uri,
      name: asset.fileName ?? `photo.${isPng ? 'png' : 'jpg'}`,
      type: isPng ? 'image/png' : 'image/jpeg',
    })
  }

  const fromGallery = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync()
    if (!permission.granted) {
      toast.error('Permite el acceso a tus fotos para elegir una imagen')
      return
    }
    handleResult(await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.7 }))
  }

  const fromCamera = async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync()
    if (!permission.granted) {
      toast.error('Permite el acceso a la cámara para tomar la foto')
      return
    }
    handleResult(await ImagePicker.launchCameraAsync({ allowsEditing: true, aspect: [1, 1], quality: 0.7 }))
  }

  const actions = [
    { icon: 'camera', label: 'Tomar una foto', onPress: fromCamera },
    { icon: 'image', label: 'Elegir de la galería', onPress: fromGallery },
  ]
  if (isNew) actions.push({ icon: 'x', label: 'Descartar la foto nueva', danger: true, onPress: () => onPick(null) })

  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>Foto</Text>
      <Pressable style={styles.frame} onPress={() => setSheet(true)} accessibilityLabel="Cambiar foto" accessibilityRole="button">
        <Avatar key={preview ?? 'none'} uri={preview} name={name} size={116} style={list.length > 0 ? styles.invalid : null} />
        <View style={styles.badge}>
          <Feather name="camera" size={16} color="#fff" />
        </View>
      </Pressable>
      <Text style={styles.hint}>Toca la foto para cambiarla · JPG o PNG, máximo 2 MB</Text>
      {list.map((message, index) => (
        <View key={index} style={styles.error}>
          <Feather name="alert-circle" size={13} color={theme.danger} />
          <Text style={styles.errorText}>{message}</Text>
        </View>
      ))}

      <ActionSheet visible={sheet} onClose={() => setSheet(false)} title="Foto de la persona" subtitle="Elige de dónde tomarla" actions={actions} />
    </View>
  )
}

export default PhotoPicker
