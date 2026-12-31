import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from 'react-native'
import { CameraView, useCameraPermissions } from 'expo-camera'
import Feather from '@expo/vector-icons/Feather'
import { usePreventRemove } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useHiddenNav } from '../../context/ChromeContext'
import { useStyles } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { navInsetOf } from '../../theme/layout'
import Button from '../../components/Button'

// Consejos que aparecen si no se logra leer (segundos desde que se abrió la cámara)
const HINTS = [
  { after: 0, text: 'Apunta al QR de {target}' },
  { after: 4, text: 'Acerca el celular hasta que el QR llene el recuadro' },
  { after: 9, text: 'Mantén el celular quieto y evita reflejos' },
  { after: 14, text: '¿Poca luz? Enciende la linterna' },
]

const FRAME = 240

const makeStyles = (t) => ({
  root: { flex: 1, backgroundColor: '#000' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 14, backgroundColor: t.bg },
  title: { fontFamily: font.montserratBold, fontSize: 17, color: t.text, textAlign: 'center' },
  text: { fontFamily: font.inter, fontSize: 14, color: t.textMuted, textAlign: 'center', lineHeight: 21 },
  frame: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    width: FRAME,
    height: FRAME,
    marginLeft: -FRAME / 2,
    marginTop: -FRAME / 2 - 40,
    borderWidth: 3,
    borderColor: 'rgba(255,255,255,0.9)',
    borderRadius: 16,
  },
  hint: {
    position: 'absolute',
    left: 20,
    right: 20,
    bottom: 110,
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  hintError: { backgroundColor: 'rgba(194,17,17,0.9)' },
  hintText: { fontFamily: font.interSemi, fontSize: 14, color: '#fff', textAlign: 'center' },
  footer: { position: 'absolute', left: 20, right: 20, bottom: 30, flexDirection: 'row', gap: 12 },
  cancel: {
    flex: 1,
    minHeight: 50,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: { fontFamily: font.poppinsSemi, fontSize: 15, color: '#24247f' },
  torch: {
    position: 'absolute',
    top: 16,
    right: 16,
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  torchOn: { backgroundColor: '#f0dc2b' },
})

/**
 * Lector de QR a pantalla completa con la cámara trasera (expo-camera v58: CameraView + onBarcodeScanned con
 * barcodeScannerSettings.barcodeTypes ['qr'] y enableTorch).
 *
 * - `accept(text)` decide si el código sirve: si devuelve un mensaje, se muestra y se sigue escaneando (como la web).
 * - Al aceptar un código se llama a `onScan(text)` una sola vez: la cámara deja de leer mientras la pantalla cambia.
 * - Mientras está abierto no se ve el menú de abajo, y volver (flecha, gesto o Atrás de Android) solo cierra el lector.
 * - Pide el permiso con un mensaje claro; si ya se negó y no se puede volver a preguntar, lleva a los ajustes.
 *
 * @param {Object} props
 * @param {string} props.target - Qué se escanea, para el consejo: "la ficha técnica" o "el puesto"
 * @param {Function} props.onScan - Recibe el texto del QR aceptado
 * @param {Function} [props.accept] - (text) => null si sirve, o un mensaje si no
 * @param {Function} props.onCancel - Cierra el lector
 */
const WorkstationScanner = ({ target, onScan, accept, onCancel }) => {
  const styles = useStyles(makeStyles)
  const [permission, requestPermission] = useCameraPermissions()
  const [torch, setTorch] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const [rejected, setRejected] = useState(null)
  const [accepted, setAccepted] = useState(false)
  const inset = navInsetOf(useSafeAreaInsets())

  useHiddenNav()
  // Con un código aceptado ya no se retiene: la pantalla puede cambiar de ruta
  const releaseBack = usePreventRemove(!accepted, () => onCancel())

  // Siempre la última versión de los callbacks sin reiniciar la cámara
  const callbacks = useRef({ onScan, accept })
  useEffect(() => {
    callbacks.current = { onScan, accept }
  })
  const done = useRef(false)
  const lastRejected = useRef(null)
  const rejectedTimer = useRef(null)

  useEffect(() => {
    const timer = setInterval(() => setSeconds((value) => value + 1), 1000)
    return () => {
      clearInterval(timer)
      clearTimeout(rejectedTimer.current)
    }
  }, [])

  const handleBarcode = ({ data }) => {
    if (done.current) return
    const problem = callbacks.current.accept?.(data) ?? null
    if (problem) {
      // Código equivocado: se avisa y se sigue; no se repite el aviso por el mismo código
      if (data !== lastRejected.current) {
        lastRejected.current = data
        setRejected(problem)
        clearTimeout(rejectedTimer.current)
        rejectedTimer.current = setTimeout(() => {
          lastRejected.current = null
          setRejected(null)
        }, 3500)
      }
      return
    }
    done.current = true
    setAccepted(true)
    releaseBack()
    callbacks.current.onScan?.(data)
  }

  if (!permission) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color="#0934a8" />
      </View>
    )
  }

  if (!permission.granted) {
    const blocked = !permission.canAskAgain
    return (
      <View style={styles.center}>
        <Feather name="camera-off" size={40} color="#0934a8" />
        <Text style={styles.title}>Se necesita la cámara</Text>
        <Text style={styles.text}>
          {blocked
            ? 'El permiso de cámara se negó. Actívalo en los ajustes del celular para leer los QR.'
            : 'KANRI usa la cámara para leer el QR de los puestos y de las fichas técnicas. Solo se usa para escanear.'}
        </Text>
        {blocked ? (
          <Button title="Abrir ajustes" icon="settings" onPress={() => Linking.openSettings()} />
        ) : (
          <Button title="Permitir cámara" icon="camera" onPress={requestPermission} />
        )}
        <Button title="Cancelar" variant="light" onPress={onCancel} />
      </View>
    )
  }

  const hint = [...HINTS].reverse().find((item) => seconds >= item.after)?.text.replace('{target}', target)

  return (
    <View style={styles.root}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        enableTorch={torch}
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={handleBarcode}
      />
      {/* Recuadro guía: el QR debe llenarlo; la lectura es sobre toda la imagen */}
      <View style={styles.frame} pointerEvents="none" />
      <Pressable
        style={[styles.torch, torch && styles.torchOn]}
        onPress={() => setTorch((value) => !value)}
        accessibilityRole="button"
        accessibilityLabel={torch ? 'Apagar linterna' : 'Encender linterna'}
      >
        <Feather name={torch ? 'zap-off' : 'zap'} size={20} color={torch ? '#24247f' : '#fff'} />
      </Pressable>
      <View style={[styles.hint, { bottom: 110 + inset }, rejected && styles.hintError]} accessibilityLiveRegion="polite">
        <Text style={styles.hintText}>{rejected || hint}</Text>
      </View>
      <View style={[styles.footer, { bottom: 30 + inset }]}>
        <Pressable style={styles.cancel} onPress={onCancel} accessibilityRole="button">
          <Text style={styles.cancelText}>Cancelar</Text>
        </Pressable>
      </View>
    </View>
  )
}

export default WorkstationScanner
