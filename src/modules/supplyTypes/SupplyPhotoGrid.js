import { useState } from 'react'
import { Image, Pressable, View } from 'react-native'
import * as ImagePicker from 'expo-image-picker'
import Feather from '@expo/vector-icons/Feather'
import Spinner from '../../components/Spinner'
import { useToast } from '../../context/ToastContext'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { cardShadow, radius } from '../../theme/layout'
import PhotoViewer from '../products/PhotoViewer'

/**
 * Fotos de un campo del insumo (el PhotoPicker de supplyTypes/supplies/Create.js y Edit.js de la web): miniaturas de
 * las fotos que el insumo ya tiene y de las recién elegidas, cada una con su X para quitarla, y un recuadro con
 * icono de cámara para agregar (sin textos). Tocar una miniatura la abre en pantalla completa. El backend acepta
 * JPG o PNG de máximo 2 MB; con «una sola foto» la nueva reemplaza a la anterior.
 *
 * @param {Array<{ id: number, uri: string }>} [props.files] - fotos que ya tiene el insumo (solo en edición)
 * @param {Array<{ uri: string, name: string, type: string }>} props.uploads - fotos nuevas
 * @param {boolean} props.multiple - varias fotos o una sola
 * @param {Function} props.onAdd - (archivos[]) => void
 * @param {Function} props.onRemoveUpload - (índice) => void
 * @param {Function} [props.onRemoveFile] - (id) => void
 * @param {boolean} [props.invalid]
 */
const MAX_BYTES = 2 * 1024 * 1024
const TYPES = ['image/jpeg', 'image/jpg', 'image/png']
const SIZE = 76

const makeStyles = (t) => ({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  thumb: { width: SIZE, height: SIZE, borderRadius: radius.input, borderWidth: 1, borderColor: t.border, backgroundColor: t.tertiaryBg, overflow: 'hidden' },
  image: { width: '100%', height: '100%' },
  loading: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: t.isDark ? 'rgba(0,0,0,0.55)' : 'rgba(255,255,255,0.8)' },
  remove: {
    position: 'absolute',
    top: 3,
    right: 3,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: t.surface,
    borderWidth: 1,
    borderColor: t.border,
    ...cardShadow,
  },
  add: {
    width: SIZE,
    height: SIZE,
    borderRadius: radius.input,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: t.gray400,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: t.tertiaryBg,
  },
  invalid: { borderColor: t.danger },
})

const Thumb = ({ uri, onOpen, onRemove, styles, theme }) => {
  // Mientras la miniatura se carga en pantalla se muestra la animación de carga
  const [loading, setLoading] = useState(true)
  return (
    <View style={styles.thumb}>
      <Pressable style={styles.image} onPress={onOpen} accessibilityLabel="Ver foto">
        <Image source={{ uri }} style={styles.image} resizeMode="cover" onLoadEnd={() => setLoading(false)} />
      </Pressable>
      {loading ? (
        <View style={styles.loading} pointerEvents="none">
          <Spinner size="small" />
        </View>
      ) : null}
      <Pressable style={styles.remove} onPress={onRemove} hitSlop={6} accessibilityLabel="Quitar foto">
        <Feather name="x" size={14} color={theme.danger} />
      </Pressable>
    </View>
  )
}

const SupplyPhotoGrid = ({ files = [], uploads = [], multiple, onAdd, onRemoveUpload, onRemoveFile, invalid }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const toast = useToast()
  const [viewing, setViewing] = useState(null)
  const photos = [...files.map((file) => ({ uri: file.uri, title: file.name })), ...uploads.map((file) => ({ uri: file.uri, title: file.name }))]

  const pick = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: !!multiple, quality: 0.7 })
    if (result.canceled || !result.assets?.length) return
    const picked = []
    for (const asset of result.assets) {
      if (asset.mimeType && !TYPES.includes(asset.mimeType)) {
        toast.error('La foto debe ser JPG o PNG')
        continue
      }
      if (asset.fileSize && asset.fileSize > MAX_BYTES) {
        toast.error('La foto pesa más de 2 MB')
        continue
      }
      const type = asset.mimeType ?? 'image/jpeg'
      picked.push({ uri: asset.uri, name: asset.fileName ?? `foto.${type === 'image/png' ? 'png' : 'jpg'}`, type })
    }
    if (picked.length) onAdd(picked)
  }

  return (
    <View style={styles.row}>
      {files.map((file, index) => (
        <Thumb key={`file-${file.id}`} uri={file.uri} styles={styles} theme={theme} onOpen={() => setViewing({ photos, index })} onRemove={() => onRemoveFile?.(file.id)} />
      ))}
      {uploads.map((file, index) => (
        <Thumb key={`upload-${file.uri}`} uri={file.uri} styles={styles} theme={theme} onOpen={() => setViewing({ photos, index: files.length + index })} onRemove={() => onRemoveUpload(index)} />
      ))}
      <Pressable style={[styles.add, invalid && styles.invalid]} onPress={pick} accessibilityLabel={multiple ? 'Agregar fotos' : 'Elegir foto'}>
        <Feather name="camera" size={22} color={theme.navyText} />
      </Pressable>
      <PhotoViewer photo={viewing} onClose={() => setViewing(null)} />
    </View>
  )
}

export default SupplyPhotoGrid
