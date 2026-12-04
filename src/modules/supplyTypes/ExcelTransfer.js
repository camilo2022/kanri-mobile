import { Modal, Pressable, ScrollView, Text, View } from 'react-native'
import Spinner from '../../components/Spinner'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Feather from '@expo/vector-icons/Feather'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { radius, navInsetOf } from '../../theme/layout'
import Button from '../../components/Button'

/**
 * Piezas visuales de la descarga y carga de Excel (ver useExcelTransfer):
 *  - BusyOverlay: ventana con indicador mientras se descarga o se sube el archivo.
 *  - ImportReportModal: hoja con los errores (422) que devolvió la importación, fila por fila.
 */
const makeStyles = (t) => ({
  backdrop: { flex: 1, backgroundColor: t.overlay, alignItems: 'center', justifyContent: 'center', padding: 24 },
  busy: { width: '100%', maxWidth: 360, backgroundColor: t.surface, borderRadius: radius.card, padding: 24, alignItems: 'center', gap: 12 },
  busyTitle: { fontFamily: font.montserratBold, fontSize: 16, color: t.textEmphasis, textAlign: 'center' },
  busyText: { fontFamily: font.inter, fontSize: 13, color: t.textMuted, textAlign: 'center' },
  sheetBackdrop: { flex: 1, backgroundColor: t.overlay, justifyContent: 'flex-end' },
  sheet: { backgroundColor: t.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 10, paddingHorizontal: 20, maxHeight: '85%' },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: t.gray300, marginBottom: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
  headIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: t.dangerSoft },
  title: { fontFamily: font.montserratBold, fontSize: 17, color: t.textEmphasis },
  subtitle: { fontFamily: font.inter, fontSize: 13, color: t.textMuted, marginTop: 2 },
  summary: { fontFamily: font.inter, fontSize: 13, lineHeight: 19, color: t.gray700, marginBottom: 12 },
  item: { borderTopWidth: 1, borderTopColor: t.border, paddingVertical: 10, gap: 2 },
  itemKey: { fontFamily: font.interSemi, fontSize: 13, color: t.textEmphasis },
  itemMessage: { fontFamily: font.inter, fontSize: 13, color: t.dangerDark },
  note: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: 12 },
  footer: { paddingTop: 12 },
})

export const BusyOverlay = ({ busy }) => {
  const styles = useStyles(makeStyles)
  return (
    <Modal visible={!!busy} transparent animationType="fade" statusBarTranslucent>
      <View style={styles.backdrop}>
        <View style={styles.busy}>
          <Spinner />
          <Text style={styles.busyTitle}>{busy?.title}</Text>
          {busy?.text ? <Text style={styles.busyText}>{busy.text}</Text> : null}
        </View>
      </View>
    </Modal>
  )
}

// 'supplys.3.name' → 'Fila 4 · name' (la clave 1 del Excel es el encabezado, por eso la fila se cuenta desde 2)
const describeKey = (key) => {
  const match = /^suppl(?:y|ie)s\.(\d+)(?:\.(.+))?$/.exec(key)
  if (!match) return key
  const row = Number(match[1]) + 1
  return match[2] ? `Fila ${row} · ${match[2].replace(/^(values|class)\./, '')}` : `Fila ${row}`
}

export const ImportReportModal = ({ report, onClose }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const insets = useSafeAreaInsets()
  const entries = Object.entries(report?.errors ?? {})
  return (
    <Modal visible={!!report} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.sheetBackdrop} onPress={onClose}>
        <Pressable style={[styles.sheet, { paddingBottom: navInsetOf(insets) + 12 }]}>
          <View style={styles.grabber} />
          <View style={styles.head}>
            <View style={styles.headIcon}>
              <Feather name="alert-triangle" size={20} color={theme.danger} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>No se cargó la información</Text>
              <Text style={styles.subtitle} numberOfLines={1}>
                {report?.fileName} → {report?.typeName}
              </Text>
            </View>
          </View>
          <Text style={styles.summary}>
            {report?.message ?? 'La importación contiene errores.'} Corrige el archivo y vuelve a cargarlo; no se guardó ningún insumo.
          </Text>
          <ScrollView showsVerticalScrollIndicator={false} bounces={false}>
            {entries.map(([key, messages]) => (
              <View key={key} style={styles.item}>
                <Text style={styles.itemKey}>{describeKey(key)}</Text>
                <Text style={styles.itemMessage}>{[].concat(messages).join(' ')}</Text>
              </View>
            ))}
            {report?.file ? <Text style={styles.note}>El servidor guardó un reporte detallado de los errores ({report.file}).</Text> : null}
          </ScrollView>
          <View style={styles.footer}>
            <Button variant="danger" title="Cerrar" onPress={onClose} />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  )
}
