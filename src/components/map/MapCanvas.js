import { useEffect, useImperativeHandle, useRef, useState } from 'react'
import { Linking, Pressable, Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { floatShadow, radius, size } from '../../theme/layout'
import Dots from '../Dots'
import PressableScale from '../PressableScale'
import MapFrame from './MapFrame'
import { locateMe } from './myPosition'
import { buildPage } from './page'
import { pinColor } from './pins'
import { COPYRIGHT_URL, TILES } from './tiles'

/**
 * Mapa con sus botones (acercar, alejar, ajustar a los datos y mi ubicación) y el aviso de fondo sin cargar. Es la base de
 * GeoMap y de MapPointPicker; una pantalla no lo usa directamente.
 *
 * @param {Object} [data] - { points, lines, fit } en el formato de map/page.js; cada objeto nuevo se dibuja
 * @param {{ latitude, longitude, move }|null} [pick] - Pin para elegir un punto; con `picker` se puede mover
 * @param {Function} [onLocated] - (posición) => void: qué hacer con "mi ubicación" en vez de dibujarla
 * @param {{ current: { send: Function } }} [ref]
 */
const COLOMBIA = { view: [4.6, -74.1], zoom: 5 } // solo la vista inicial, mientras no hay puntos

const makeStyles = (t) => ({
  fill: { flex: 1, backgroundColor: t.surfaceAlt },
  buttons: { position: 'absolute', top: 12, right: 12, gap: 10 },
  zoom: { borderRadius: radius.button, backgroundColor: t.surface, ...floatShadow },
  button: { width: size.touch, height: size.touch, borderRadius: radius.button, alignItems: 'center', justifyContent: 'center', backgroundColor: t.surface },
  float: floatShadow,
  line: { height: 1, marginHorizontal: 10, backgroundColor: t.border },
  notices: { position: 'absolute', top: 12, left: 12, right: 68, gap: 8 },
  notice: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, borderRadius: radius.input, padding: 10, backgroundColor: t.surface, ...floatShadow },
  noticeText: { fontFamily: font.inter, fontSize: 12, lineHeight: 17, color: t.text },
  settings: { alignSelf: 'flex-start', justifyContent: 'center', minHeight: size.touch, marginBottom: -8 },
  settingsText: { fontFamily: font.poppinsSemi, fontSize: 13, color: t.blue },
})

const MapButton = ({ icon, label, onPress, floating = false }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  return (
    <PressableScale scaleTo={0.9} style={[styles.button, floating && styles.float]} onPress={onPress} accessibilityRole="button" accessibilityLabel={label}>
      <Feather name={icon} size={20} color={theme.gray800} />
    </PressableScale>
  )
}

const MapCanvas = ({ ref, data, pick, picker = false, canFit = false, onTap, onLine, onClear, onPick, onLocated, label }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const frame = useRef(null)
  const alive = useRef(true)
  const drawn = useRef(0)
  const [html] = useState(() => buildPage({ tiles: TILES.url, attribution: TILES.attribution, maxZoom: TILES.maxZoom, ...COLOMBIA, brand: pinColor('danger'), picker }))
  const [loads, setLoads] = useState(0) // cuántas veces avisó la página que está lista: si se reinicia, se le reenvía todo
  const [tilesOk, setTilesOk] = useState(true)
  const [locating, setLocating] = useState(false)
  const [notice, setNotice] = useState(null) // por qué no se pudo ubicar; va aquí y no en un aviso, que quedaría detrás de una ventana
  const send = (message) => frame.current?.send(message)

  useImperativeHandle(ref, () => ({ send }))
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  useEffect(() => {
    if (loads) send({ type: 'theme', dark: theme.isDark, colors: { surface: theme.surface, text: theme.text, link: theme.blue, brand: theme.navy } })
  }, [loads, theme])
  useEffect(() => {
    if (!loads || !data) return
    // Una página recién abierta (o reiniciada por el sistema) siempre se ajusta a los datos
    send({ type: 'data', ...data, fit: data.fit || drawn.current !== loads })
    drawn.current = loads
  }, [loads, data])
  useEffect(() => {
    if (loads && picker) send({ type: 'pick', latitude: pick?.latitude ?? null, longitude: pick?.longitude ?? null, move: pick?.move })
  }, [loads, picker, pick?.latitude, pick?.longitude, pick?.move])

  const receive = (message) => {
    if (message.type === 'ready') setLoads((current) => current + 1)
    else if (message.type === 'tap') onTap?.(message.index)
    else if (message.type === 'line') onLine?.(message.index, message.vertex)
    else if (message.type === 'clear') onClear?.()
    else if (message.type === 'pick') onPick?.({ latitude: message.latitude, longitude: message.longitude })
    else if (message.type === 'tiles') setTilesOk(message.ok)
    else if (message.type === 'credit') Linking.openURL(COPYRIGHT_URL).catch(() => {})
  }

  const locate = async () => {
    if (locating) return
    setLocating(true)
    setNotice(null)
    try {
      const position = await locateMe()
      if (!alive.current) return
      if (onLocated) onLocated(position)
      else send({ type: 'me', latitude: position.latitude, longitude: position.longitude })
      if (position.approximate) setNotice({ message: 'Solo diste permiso para la ubicación aproximada: el punto puede quedar lejos de donde estás.', openSettings: position.openSettings })
    } catch (error) {
      if (alive.current) setNotice({ message: error?.message ?? 'No se pudo obtener tu ubicación.', openSettings: error?.openSettings })
    } finally {
      if (alive.current) setLocating(false)
    }
  }

  return (
    <View style={styles.fill} accessibilityLabel={label}>
      <MapFrame ref={frame} html={html} onMessage={receive} />
      <View style={styles.notices} pointerEvents="box-none">
        {notice ? (
          <View style={styles.notice} accessibilityLiveRegion="polite">
            <Feather name="alert-circle" size={16} color={theme.warningDark} />
            <View style={{ flex: 1 }}>
              <Text style={styles.noticeText}>{notice.message}</Text>
              {notice.openSettings ? (
                <Pressable style={styles.settings} onPress={notice.openSettings} accessibilityRole="button">
                  <Text style={styles.settingsText}>Abrir ajustes</Text>
                </Pressable>
              ) : null}
            </View>
            <Pressable onPress={() => setNotice(null)} hitSlop={12} accessibilityRole="button" accessibilityLabel="Cerrar aviso">
              <Feather name="x" size={16} color={theme.gray500} />
            </Pressable>
          </View>
        ) : null}
        {tilesOk ? null : (
          <View style={styles.notice} pointerEvents="none" accessibilityLiveRegion="polite">
            <Feather name="wifi-off" size={16} color={theme.warningDark} />
            <Text style={[styles.noticeText, { flex: 1 }]}>El fondo del mapa no cargó. Revisa tu conexión; los puntos siguen en su lugar.</Text>
          </View>
        )}
      </View>
      <View style={styles.buttons} pointerEvents="box-none">
        <View style={styles.zoom}>
          <MapButton icon="plus" label="Acercar" onPress={() => send({ type: 'zoom', by: 1 })} />
          <View style={styles.line} />
          <MapButton icon="minus" label="Alejar" onPress={() => send({ type: 'zoom', by: -1 })} />
        </View>
        {canFit ? <MapButton icon="maximize" label="Ver todos los puntos" onPress={() => send({ type: 'fit' })} floating /> : null}
        {locating ? (
          <View style={[styles.button, styles.float]} accessibilityLabel="Buscando tu ubicación">
            <Dots />
          </View>
        ) : (
          <MapButton icon="crosshair" label="Mi ubicación" onPress={locate} floating />
        )}
      </View>
    </View>
  )
}

export default MapCanvas
