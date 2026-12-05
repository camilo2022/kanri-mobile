import { useState } from 'react'
import { Image, Modal, Pressable, Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow } from '../../theme/layout'
import ImagePickerField from '../../components/ImagePickerField'

/**
 * Fotos de la ficha técnica (InformationTechnicalSheet*.js de la web): ver la imagen a pantalla completa (la lupa) y,
 * al elegir una foto nueva en una ficha que ya existe, quitarla para volver a la guardada ("Eliminar imagen cargada").
 */
const makeStyles = (t) => ({
  overlay: { flex: 1, backgroundColor: t.overlay, alignItems: 'center', justifyContent: 'center' },
  full: { width: '100%', height: '85%' },
  close: { position: 'absolute', right: 20, width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: t.primary },
  readOnlyWrap: { marginBottom: 16 },
  label: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginBottom: 6 },
  thumb: { width: '100%', height: 220, borderRadius: 12, backgroundColor: t.gray100, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  // Mismo botón de ampliar que las fotos al editar la ficha: círculo pequeño con la lupa
  zoomBadge: { position: 'absolute', top: 8, right: 8, width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: t.surface, borderWidth: 1, borderColor: t.border, ...cardShadow },
  none: { fontFamily: font.inter, fontSize: 13, color: t.textMuted },
})

/** Visor de una imagen a pantalla completa; se cierra tocando el fondo o la X */
export const PhotoViewer = ({ uri, onClose }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const insets = useSafeAreaInsets()
  if (!uri) return null
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.overlay} onPress={onClose}>
        <Image source={{ uri }} style={styles.full} resizeMode="contain" resizeMethod="resize" />
        <Pressable onPress={onClose} style={[styles.close, { top: insets.top + 12 }]} accessibilityLabel="Cerrar">
          <Feather name="x" size={22} color={theme.onBrand} />
        </Pressable>
      </Pressable>
    </Modal>
  )
}

/**
 * Foto editable como en la web: los iconos van dentro de la imagen (cambiar, ampliar y, si se eligió una nueva sobre una
 * guardada, volver a la guardada). `uri` es la vista previa actual; `savedUri` la de la ficha guardada.
 */
export const SheetPhotoField = ({ label, required, errors, uri, savedUri, hasNew, onPick, onRevert, disabled }) => {
  const [viewing, setViewing] = useState(null)
  const actions = [
    ...(uri ? [{ icon: 'zoom-in', label: 'Ampliar', onPress: () => setViewing(uri) }] : []),
    ...(hasNew && savedUri && !disabled ? [{ icon: 'rotate-ccw', label: 'Quitar imagen cargada', danger: true, onPress: onRevert }] : []),
  ]
  return (
    <View>
      <ImagePickerField label={label} required={required} errors={errors} uri={uri} onChange={(asset) => !disabled && onPick(asset)} actions={actions} canChange={!disabled} camera />
      <PhotoViewer uri={viewing} onClose={() => setViewing(null)} />
    </View>
  )
}

/** Foto de solo lectura (vista de la ficha y edición de un proceso): miniatura que se amplía al tocarla */
export const SheetPhotoView = ({ label, uri }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const [viewing, setViewing] = useState(null)
  return (
    <View style={styles.readOnlyWrap}>
      <Text style={styles.label}>{label}</Text>
      <Pressable style={styles.thumb} disabled={!uri} onPress={() => setViewing(uri)} accessibilityLabel={`Ampliar ${label}`}>
        {uri ? (
          <Image source={{ uri }} style={{ width: '100%', height: '100%' }} resizeMode="contain" resizeMethod="resize" />
        ) : (
          <>
            <Feather name="image" size={30} color={theme.gray400} />
            <Text style={styles.none}>No hay foto</Text>
          </>
        )}
        {uri ? (
          <View style={styles.zoomBadge}>
            <Feather name="zoom-in" size={15} color={theme.gray700} />
          </View>
        ) : null}
      </Pressable>
      <PhotoViewer uri={viewing} onClose={() => setViewing(null)} />
    </View>
  )
}
