import { useState } from 'react'
import { Modal, Pressable, ScrollView, Share, Text, View } from 'react-native'
import Spinner from '../../components/Spinner'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Directory, File, Paths } from 'expo-file-system'
import Feather from '@expo/vector-icons/Feather'
import { useToast } from '../../context/ToastContext'
import { fileSlug, shareFile } from '../../services/supplyTypes.service'
import QrCodeView, { parseQr, qrToBmp } from '../../components/QrCodeView'
import Button from '../../components/Button'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { radius, navInsetOf } from '../../theme/layout'

/**
 * Hoja con el QR del puesto de trabajo (proceso, subproceso u operación), como ModalQrWorkstation de la web.
 * La web lo imprime; el celular no imprime: aquí se escanea desde la pantalla, se comparte como imagen (BMP armado
 * a partir del QR que devuelve la API) o se comparte el enlace.
 *
 * @param {boolean} props.visible
 * @param {boolean} props.loading - Mientras se genera el QR
 * @param {Object|null} props.data - Respuesta de la API: { qr, url, workstation: { type, id, name, path } }
 */
const makeStyles = (t) => ({
  backdrop: { flex: 1, backgroundColor: t.overlay, justifyContent: 'flex-end' },
  sheet: { backgroundColor: t.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 10, paddingHorizontal: 20, maxHeight: '92%' },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: t.gray300, marginBottom: 12 },
  title: { fontFamily: font.montserratBold, fontSize: 18, color: t.textEmphasis, textAlign: 'center' },
  path: { fontFamily: font.inter, fontSize: 13, color: t.textMuted, textAlign: 'center', marginTop: 10 },
  name: { fontFamily: font.montserratBold, fontSize: 16, color: t.textEmphasis, textAlign: 'center', marginTop: 2 },
  qrBox: { alignSelf: 'center', padding: 14, backgroundColor: '#ffffff', borderRadius: radius.card, borderWidth: 1, borderColor: t.border, marginTop: 16 },
  notice: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', backgroundColor: t.infoSoft, borderRadius: radius.input, padding: 12, marginTop: 16 },
  noticeText: { flex: 1, fontFamily: font.inter, fontSize: 13, lineHeight: 19, color: t.navyText },
  hint: { fontFamily: font.inter, fontSize: 13, color: t.textMuted, textAlign: 'center', marginTop: 12 },
  url: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, textAlign: 'center', marginTop: 10 },
  buttons: { gap: 10, marginTop: 16 },
  close: { alignItems: 'center', justifyContent: 'center', minHeight: 48, marginTop: 8, borderRadius: 14, backgroundColor: t.danger },
  closeText: { fontFamily: font.poppinsSemi, fontSize: 15, color: t.onBrand },
  loading: { alignItems: 'center', paddingVertical: 40, gap: 12 },
  loadingText: { fontFamily: font.montserratBold, fontSize: 11, letterSpacing: 1.5, color: t.gray500 },
})

const QrModal = ({ visible, loading, data, onClose }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const insets = useSafeAreaInsets()
  const toast = useToast()
  const [sharing, setSharing] = useState(false)
  const workstation = data?.workstation
  const parsed = data?.qr ? parseQr(data.qr) : null

  // Dibuja el QR en un BMP dentro del caché y abre la hoja de compartir del sistema
  const shareImage = async () => {
    if (!parsed) return
    setSharing(true)
    try {
      const folder = new Directory(Paths.cache, 'kanri-qr')
      folder.create({ idempotent: true, intermediates: true })
      const file = new File(folder, `qr-${fileSlug(workstation?.name)}.bmp`)
      if (file.exists) file.delete()
      await file.write(qrToBmp(parsed, 10))
      await shareFile(file, { title: `QR ${workstation?.name ?? ''}`.trim(), mimeType: 'image/bmp' })
    } catch (error) {
      toast.error(error?.error?.message ?? 'No se pudo compartir la imagen del QR')
    } finally {
      setSharing(false)
    }
  }

  const shareLink = () => Share.share({ message: data.url, title: `QR ${workstation?.name ?? ''}` }).catch(() => {})

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={[styles.sheet, { paddingBottom: navInsetOf(insets) + 8 }]}>
          <View style={styles.grabber} />
          <ScrollView showsVerticalScrollIndicator={false} bounces={false}>
            <Text style={styles.title}>Código QR del puesto</Text>
            {loading ? (
              <View style={styles.loading}>
                <Spinner />
                <Text style={styles.loadingText}>GENERANDO CÓDIGO QR...</Text>
              </View>
            ) : data ? (
              <>
                {workstation?.path && workstation.path !== workstation.name ? <Text style={styles.path}>{workstation.path}</Text> : null}
                {workstation?.name ? <Text style={styles.name}>{workstation.name}</Text> : null}
                {parsed ? (
                  <View style={styles.qrBox}>
                    <QrCodeView qr={data.qr} size={230} />
                  </View>
                ) : (
                  <Text style={styles.hint}>No se pudo dibujar el código QR en el celular. Comparte el enlace o genéralo desde la web.</Text>
                )}
                <View style={styles.notice}>
                  <Feather name="smartphone" size={18} color={theme.navyText} />
                  <Text style={styles.noticeText}>
                    Desde el celular este código se escanea en pantalla o se comparte; no se imprime. Para imprimirlo y pegarlo en el puesto de trabajo, genéralo desde la web.
                  </Text>
                </View>
                {data.url ? (
                  <Text style={styles.url} selectable numberOfLines={2}>
                    {data.url}
                  </Text>
                ) : null}
              </>
            ) : (
              <Text style={styles.hint}>No se pudo generar el código QR.</Text>
            )}

            {!loading && data ? (
              <View style={styles.buttons}>
                {parsed ? <Button variant="save" icon="image" title="Compartir QR como imagen" loading={sharing} onPress={shareImage} /> : null}
                {data.url ? <Button variant="light" icon="link" title="Compartir enlace" disabled={sharing} onPress={shareLink} /> : null}
              </View>
            ) : null}
            <Pressable style={styles.close} onPress={onClose}>
              <Text style={styles.closeText}>Cerrar</Text>
            </Pressable>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  )
}

export default QrModal
