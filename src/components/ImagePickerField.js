import { useEffect, useState } from 'react'
import { Image, Pressable, StyleSheet, Text, View } from 'react-native'
import * as ImagePicker from 'expo-image-picker'
import Feather from '@expo/vector-icons/Feather'
import { useStyles, useTheme } from '../theme/ThemeContext'
import { font } from '../theme/fonts'
import { cardShadow } from '../theme/layout'
import { FieldLabel } from './forms'
import Spinner from './Spinner'
import ActionSheet from './ActionSheet'
import { useToast } from '../context/ToastContext'

/**
 * Campo para elegir una imagen de la galería (el input type="file" de la web). Muestra la vista previa y valida
 * lo mismo que el backend: JPG, PNG o WEBP de máximo 2 MB.
 *
 * @param {string} label
 * @param {boolean} [required]
 * @param {string|string[]} [errors] - errores del backend (422)
 * @param {string|null} uri - vista previa actual (imagen nueva o la que ya tiene el registro)
 * @param {Function} onChange - ({ file: { uri, name, type }, uri }) con la imagen elegida
 * @param {'circle'|'rect'} [shape]
 * @param {number} [height] - alto de la zona rectangular (por defecto 200)
 * @param {Array} [actions] - { icon, label, onPress, danger }: iconos sobre la imagen (junto al de cambiar, como la web);
 *   Cambiar la imagen siempre es un icono dentro del recuadro, sin textos
 * @param {boolean} [camera] - al elegir la imagen se ofrece también tomar la foto con la cámara (hoja Galería / Cámara)
 */
const MAX_BYTES = 2 * 1024 * 1024
const TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp']

const makeStyles = (t) => ({
  group: { marginBottom: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  box: {
    backgroundColor: t.isDark ? t.tertiaryBg : t.gray50,
    borderWidth: 1,
    borderColor: t.border,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  // Zona punteada mientras no hay imagen (como los selectores de archivo de las apps móviles)
  dashed: { borderStyle: 'dashed', borderColor: t.gray400 },
  circle: { width: 96, height: 96, borderRadius: 48 },
  rect: { width: '100%', borderRadius: 12 },
  invalid: { borderColor: t.danger },
  // Un pequeño margen para que la imagen no quede pegada al borde del contenedor
  withImage: { padding: 6 },
  image: { width: '100%', height: '100%' },
  // Los logos suelen ser PNG con transparencia pensados para fondo claro
  imageWhite: { backgroundColor: '#fff' },
  empty: { alignItems: 'center', gap: 8, padding: 8 },
  emptyIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: t.infoSoft,
  },
  badge: {
    position: 'absolute',
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: t.surface,
    borderWidth: 1,
    borderColor: t.border,
    ...cardShadow,
  },
  badgeRect: { top: 8, right: 8 },
  badgeCircle: { bottom: -2, right: -2 },
  overlay: {
    position: 'absolute',
    top: 8,
    right: 8,
    flexDirection: 'row',
    gap: 8,
  },
  overlayButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: t.surface,
    borderWidth: 1,
    borderColor: t.border,
    ...cardShadow,
  },
  loading: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', backgroundColor: t.isDark ? 'rgba(0,0,0,0.55)' : 'rgba(255,255,255,0.8)', zIndex: 3 },
  feedback: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  feedbackText: {
    flexShrink: 1,
    fontFamily: font.inter,
    fontSize: 12,
    color: t.danger,
  },
})

const ImagePickerField = ({ label, required, errors, uri, onChange, shape = 'rect', height = 200, actions, canChange = true, camera = false }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const toast = useToast()
  const [sourceSheet, setSourceSheet] = useState(false)
  const [localError, setLocalError] = useState(null)
  // Mientras la imagen elegida se carga en pantalla: se muestra una animación y no se deja elegir otra
  const [loadingUri, setLoadingUri] = useState(null)
  const busy = !!loadingUri

  // Red de seguridad: si el padre rechaza la imagen y nunca llega a mostrarse, no se queda cargando para siempre
  useEffect(() => {
    if (!loadingUri) return undefined
    const timer = setTimeout(() => setLoadingUri(null), 15000)
    return () => clearTimeout(timer)
  }, [loadingUri])
  const list = [...(Array.isArray(errors) ? errors : errors ? [errors] : []), ...(localError ? [localError] : [])]
  const circle = shape === 'circle'
  const inline = !circle && !!actions

  // Con `camera`, tocar para elegir abre la hoja Galería / Cámara; sin ella, abre la galería directamente
  const pick = () => {
    if (busy) return
    if (camera) setSourceSheet(true)
    else fromGallery()
  }

  const fromGallery = async () => receive(await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 }))

  const fromCamera = async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync()
    if (!permission.granted) {
      toast.warning('Se necesita permiso para usar la cámara')
      return
    }
    receive(await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.7 }))
  }

  const receive = (result) => {
    setLocalError(null)
    if (result.canceled || !result.assets?.length) return
    const asset = result.assets[0]
    if (asset.mimeType && !TYPES.includes(asset.mimeType)) {
      setLocalError('Extensión inválida. Permitidas jpg, jpeg, png, webp.')
      return
    }
    if (asset.fileSize && asset.fileSize > MAX_BYTES) {
      setLocalError('Se permite máximo 2 MB.')
      return
    }
    const type = asset.mimeType ?? 'image/jpeg'
    const name = asset.fileName ?? `imagen.${{ 'image/png': 'png', 'image/webp': 'webp' }[type] ?? 'jpg'}`
    setLoadingUri(asset.uri)
    onChange({ file: { uri: asset.uri, name, type }, uri: asset.uri })
  }

  const preview = (
    <Pressable
      onPress={(inline && uri) || !canChange ? undefined : pick}
      accessibilityLabel={`Elegir ${label}`}
      style={[styles.box, circle ? styles.circle : [styles.rect, { height }], !uri && styles.dashed, !!uri && styles.withImage, uri && circle && styles.imageWhite, list.length > 0 && styles.invalid]}
    >
      {uri ? (
        <Image source={{ uri }} style={styles.image} resizeMode="contain" resizeMethod="resize" onLoadEnd={() => setLoadingUri((current) => (current === uri ? null : current))} />
      ) : (
        <View style={styles.empty}>
          {circle ? (
            <Feather name="image" size={26} color={theme.gray400} />
          ) : (
            <>
              <View style={styles.emptyIcon}>
                <Feather name="upload" size={20} color={theme.navyText} />
              </View>
            </>
          )}
        </View>
      )}
      {busy ? (
        <View style={styles.loading}>
          <Spinner size="small" />
        </View>
      ) : null}
    </Pressable>
  )

  // Con imagen, el icono para cambiarla va dentro del recuadro; sin imagen, el propio recuadro ya muestra el icono de subir
  const changeIcon = (position) => (
    <Pressable style={[styles.badge, styles[position]]} onPress={pick} accessibilityLabel="Cambiar imagen">
      <Feather name="upload" size={15} color={theme.navyText} />
    </Pressable>
  )

  return (
    <View style={styles.group}>
      <FieldLabel icon="image" label={label} required={required} />
      {circle ? (
        <View style={styles.row}>
          <View>
            {preview}
            {uri && canChange ? changeIcon('badgeCircle') : null}
          </View>
        </View>
      ) : inline ? (
        <View>
          {preview}
          <View style={styles.overlay}>
            {canChange ? (
              <Pressable style={styles.overlayButton} onPress={pick} accessibilityLabel={uri ? 'Cambiar imagen' : 'Elegir imagen'}>
                <Feather name="upload" size={16} color={theme.navyText} />
              </Pressable>
            ) : null}
            {actions.map((action) => (
              <Pressable key={action.icon} style={styles.overlayButton} onPress={action.onPress} accessibilityLabel={action.label}>
                <Feather name={action.icon} size={16} color={action.danger ? theme.danger : theme.navyText} />
              </Pressable>
            ))}
          </View>
        </View>
      ) : (
        <View>
          {preview}
          {uri && canChange ? changeIcon('badgeRect') : null}
        </View>
      )}
      {list.map((message, index) => (
        <View key={index} style={styles.feedback}>
          <Feather name="alert-circle" size={13} color={theme.danger} />
          <Text style={styles.feedbackText}>{message}</Text>
        </View>
      ))}
      {camera ? (
        <ActionSheet
          visible={sourceSheet}
          onClose={() => setSourceSheet(false)}
          title={label}
          subtitle="¿Cómo quieres agregar la foto?"
          actions={[
            { icon: 'image', label: 'Elegir de la galería', onPress: fromGallery },
            { icon: 'camera', label: 'Tomar foto', onPress: fromCamera },
          ]}
        />
      ) : null}
    </View>
  )
}

export default ImagePickerField
