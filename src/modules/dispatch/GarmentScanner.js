import { useEffect, useRef, useState } from 'react'
import { Linking, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native'
import { CameraView, useCameraPermissions } from 'expo-camera'
import * as Haptics from 'expo-haptics'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Feather from '@expo/vector-icons/Feather'
import Button from '../../components/Button'
import Spinner from '../../components/Spinner'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { navInsetOf, radius, size } from '../../theme/layout'

/**
 * Lector de las etiquetas de las prendas: la cámara queda abierta y cada lectura suma una unidad. Las prendas de una misma
 * talla llevan el mismo código, por eso el código solo vuelve a contar cuando deja de verse un momento: se aparta la prenda
 * y se apunta a la siguiente.
 *
 * @param {Function} onRead - (texto) => { ok: boolean, title: string, text: string }: suma la unidad y dice cómo va
 * @param {Function} onUndo - () => texto de lo que se devolvió, o null
 * @param {Function} onClose
 */
const AWAY = 1200 // ms sin ver el código para volver a contarlo
const BARCODES = { barcodeTypes: ['code128', 'code39', 'code93', 'qr', 'datamatrix'] }

const makeStyles = (t) => ({
  root: { flex: 1, backgroundColor: t.shadowColor },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 14, backgroundColor: t.bg },
  title: { fontFamily: font.montserratBold, fontSize: 17, color: t.textEmphasis, textAlign: 'center' },
  text: { fontFamily: font.inter, fontSize: 14, lineHeight: 21, color: t.textMuted, textAlign: 'center' },
  frame: { position: 'absolute', top: '26%', left: 28, right: 28, height: 170, borderWidth: 3, borderColor: t.onBrand, borderRadius: radius.card },
  frameOk: { borderColor: t.success },
  frameBad: { borderColor: t.danger },
  torch: { position: 'absolute', right: 16, width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: t.navy },
  panel: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: t.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: 20, gap: 12 },
  result: { borderRadius: radius.card, padding: 14, gap: 2, minHeight: 76, justifyContent: 'center', backgroundColor: t.surfaceAlt },
  ok: { backgroundColor: t.successSoft },
  bad: { backgroundColor: t.dangerSoft },
  resultTitle: { fontFamily: font.montserratBold, fontSize: 18, color: t.textEmphasis },
  resultText: { fontFamily: font.inter, fontSize: 14, lineHeight: 20, color: t.text },
  buttons: { flexDirection: 'row', gap: 12, minHeight: size.button },
})

const vibrate = (type) => {
  if (Platform.OS !== 'web') Haptics.notificationAsync(type).catch(() => {})
}

const GarmentScanner = ({ onRead, onUndo, onClose }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const insets = useSafeAreaInsets()
  const [permission, requestPermission] = useCameraPermissions()
  const [torch, setTorch] = useState(false)
  const [result, setResult] = useState(null)
  const seen = useRef({ data: null, at: 0 })
  // Siempre la última versión sin reiniciar la cámara
  const read = useRef(onRead)
  useEffect(() => {
    read.current = onRead
  })

  const handle = ({ data }) => {
    const now = Date.now()
    const repeated = seen.current.data === data && now - seen.current.at < AWAY
    seen.current = { data, at: now }
    if (repeated) return
    const next = read.current(data)
    vibrate(next.ok ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error)
    setResult(next)
  }

  const undo = () => {
    const text = onUndo()
    if (text) setResult({ ok: true, undone: true, title: 'Lectura devuelta', text })
  }

  const content = () => {
    if (!permission) {
      return (
        <View style={styles.center}>
          <Spinner />
        </View>
      )
    }
    if (!permission.granted) {
      const blocked = !permission.canAskAgain
      return (
        <View style={styles.center}>
          <Feather name="camera-off" size={40} color={theme.navyText} />
          <Text style={styles.title}>Se necesita la cámara</Text>
          <Text style={styles.text}>{blocked ? 'El permiso de cámara se negó. Actívalo en los ajustes del celular para leer las etiquetas.' : 'KANRI usa la cámara para leer la etiqueta de cada prenda. Solo se usa para escanear.'}</Text>
          {blocked ? <Button title="Abrir ajustes" icon="settings" onPress={() => Linking.openSettings()} /> : <Button title="Permitir cámara" icon="camera" onPress={requestPermission} />}
          <Button title="Cerrar" variant="light" onPress={onClose} />
        </View>
      )
    }
    return (
      <View style={styles.root}>
        <CameraView style={StyleSheet.absoluteFill} facing="back" enableTorch={torch} barcodeScannerSettings={BARCODES} onBarcodeScanned={handle} />
        <View style={[styles.frame, result && (result.ok ? styles.frameOk : styles.frameBad)]} pointerEvents="none" />
        <Pressable style={[styles.torch, { top: insets.top + 12 }]} onPress={() => setTorch((value) => !value)} accessibilityRole="button" accessibilityLabel={torch ? 'Apagar linterna' : 'Encender linterna'}>
          <Feather name={torch ? 'zap-off' : 'zap'} size={20} color={theme.onBrand} />
        </Pressable>
        <View style={[styles.panel, { paddingBottom: navInsetOf(insets) + 16 }]}>
          <View style={[styles.result, result && (result.ok ? styles.ok : styles.bad)]} accessibilityLiveRegion="polite">
            <Text style={styles.resultTitle}>{result?.title ?? 'Apunta a la etiqueta'}</Text>
            <Text style={styles.resultText}>{result?.text ?? 'Cada lectura suma una unidad. Aparta la prenda y apunta a la siguiente.'}</Text>
          </View>
          <View style={styles.buttons}>
            <Button title="Devolver" icon="rotate-ccw" variant="light" style={{ flex: 1 }} onPress={undo} disabled={!result?.ok || result.undone} />
            <Button title="Terminar" icon="check" variant="save" style={{ flex: 1 }} onPress={onClose} />
          </View>
        </View>
      </View>
    )
  }

  return (
    <Modal visible animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      {content()}
    </Modal>
  )
}

export default GarmentScanner
