import { useState } from 'react'
import { Modal, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Feather from '@expo/vector-icons/Feather'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { navInsetOf, radius, size } from '../../theme/layout'
import Button from '../Button'
import PressableScale from '../PressableScale'
import MapCanvas from './MapCanvas'

/**
 * Campo "Elegir en el mapa": un botón que abre el mapa a pantalla completa para marcar un punto tocando, arrastrando el pin o
 * con la ubicación actual. No guarda nada: entrega las coordenadas y el formulario decide.
 *
 *   <MapPointPicker latitude={values.latitude} longitude={values.longitude}
 *     onChange={({ latitude, longitude }) => form.patch({ latitude, longitude })} />
 *
 * @param {string|number|null} latitude - Punto actual; vacío o fuera de rango abre el mapa sin pin
 * @param {string|number|null} longitude
 * @param {Function} onChange - ({ latitude: '7.8939000', longitude: '-72.5078000' }) => void, como texto y con los 7
 *   decimales que guarda la base de datos
 */
const makeStyles = (t) => ({
  field: { marginBottom: 16 },
  screen: { flex: 1, backgroundColor: t.bg },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingBottom: 12 },
  back: { width: size.touch, height: size.touch, borderRadius: size.touch / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: t.surface, borderWidth: 1, borderColor: t.border },
  title: { fontFamily: font.montserratBold, fontSize: 18, color: t.textEmphasis },
  hint: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: 1 },
  footer: { backgroundColor: t.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingHorizontal: 16, paddingTop: 14, gap: 12 },
  place: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  placeText: { flex: 1, fontFamily: font.interSemi, fontSize: 14, color: t.textEmphasis },
  empty: { fontFamily: font.inter, color: t.textMuted },
})

const toNumber = (value, limit) => {
  const text = String(value ?? '').trim()
  const number = Number(text)
  return text && Number.isFinite(number) && Math.abs(number) <= limit ? number : null
}

const toPoint = (latitude, longitude) => {
  const point = { latitude: toNumber(latitude, 90), longitude: toNumber(longitude, 180), move: true }
  return point.latitude === null || point.longitude === null ? null : point
}

const PickerScreen = ({ initial, title, onPick, onClose }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const insets = useSafeAreaInsets()
  const [point, setPoint] = useState(initial)

  return (
    <View style={styles.screen}>
      <View style={[styles.head, { paddingTop: Math.max(insets.top, 12) + 6 }]}>
        <PressableScale scaleTo={0.9} style={styles.back} onPress={onClose} accessibilityRole="button" accessibilityLabel="Cerrar sin cambiar el punto">
          <Feather name="x" size={20} color={theme.gray800} />
        </PressableScale>
        <View style={{ flex: 1 }}>
          <Text style={styles.title} numberOfLines={1}>
            {title}
          </Text>
          <Text style={styles.hint}>Toca el mapa o arrastra el pin hasta el lugar exacto.</Text>
        </View>
      </View>
      <MapCanvas
        picker
        pick={point}
        onPick={setPoint}
        onLocated={({ latitude, longitude }) => setPoint({ latitude: Number(latitude.toFixed(7)), longitude: Number(longitude.toFixed(7)), move: Date.now() })}
        label="Mapa para elegir un punto"
      />
      <View style={[styles.footer, { paddingBottom: navInsetOf(insets) + 14 }]}>
        <View style={styles.place} accessibilityLiveRegion="polite">
          <Feather name="map-pin" size={16} color={point ? theme.danger : theme.gray400} />
          <Text style={[styles.placeText, !point && styles.empty]}>{point ? `${point.latitude.toFixed(7)}, ${point.longitude.toFixed(7)}` : 'Todavía no has marcado un punto.'}</Text>
        </View>
        <Button variant="save" icon="check" title="Usar este punto" disabled={!point} onPress={() => onPick({ latitude: point.latitude.toFixed(7), longitude: point.longitude.toFixed(7) })} />
      </View>
    </View>
  )
}

const MapPointPicker = ({ latitude, longitude, onChange, title = 'Elegir en el mapa', disabled = false }) => {
  const styles = useStyles(makeStyles)
  const [open, setOpen] = useState(false)
  const current = toPoint(latitude, longitude)
  const close = () => setOpen(false)

  return (
    <View style={styles.field}>
      <Button variant="light" icon="map-pin" title={current ? 'Ver o cambiar en el mapa' : title} disabled={disabled} onPress={() => setOpen(true)} />
      <Modal visible={open} animationType="slide" onRequestClose={close} statusBarTranslucent>
        <PickerScreen
          initial={current}
          title={title}
          onClose={close}
          onPick={(point) => {
            onChange(point)
            close()
          }}
        />
      </Modal>
    </View>
  )
}

export default MapPointPicker
