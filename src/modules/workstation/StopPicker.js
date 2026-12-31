import { useState } from 'react'
import { Modal, Pressable, ScrollView, Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useStyles } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { radius, navInsetOf } from '../../theme/layout'
import SearchInput from '../../components/SearchInput'
import { matchesWords } from './workstationModel'

const makeStyles = (t) => ({
  backdrop: { flex: 1, backgroundColor: t.overlay, justifyContent: 'flex-end' },
  sheet: { backgroundColor: t.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, gap: 12, maxHeight: '85%' },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: t.gray300, marginBottom: 4 },
  title: { fontFamily: font.montserratBold, fontSize: 17, color: t.text },
  text: { fontFamily: font.inter, fontSize: 14, color: t.gray600, lineHeight: 20 },
  option: {
    minHeight: 52,
    borderRadius: radius.button,
    borderWidth: 1,
    borderColor: t.border,
    backgroundColor: t.gray50,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  // Sin flex: dentro de una columna el nombre se pegaba arriba en vez de quedar centrado con su fila
  optionName: { fontFamily: font.interSemi, fontSize: 15, color: t.text },
  optionText: { flex: 1, fontFamily: font.interSemi, fontSize: 15, color: t.text },
  cancel: { minHeight: 50, borderRadius: radius.button, alignItems: 'center', justifyContent: 'center', backgroundColor: t.tertiaryBg },
  cancelText: { fontFamily: font.poppinsSemi, fontSize: 15, color: t.text },
  empty: { fontFamily: font.inter, fontSize: 13, color: t.gray500 },
  group: { fontFamily: font.poppinsSemi, fontSize: 11, letterSpacing: 0.8, color: t.gray500, marginTop: 4 },
  minutes: { fontFamily: font.montserratBold, fontSize: 13, color: t.textEmphasis },
})

/**
 * Registrar una parada (ModalStop de la web). Dos grupos con buscador y conteo: programadas (almuerzo, descanso: duran su
 * tiempo y terminan solas; no se pueden elegir si acabarían después del fin del turno) y no programadas (paro mecánico,
 * falta de insumos…: empiezan ahora y se terminan con «Terminar parada»).
 *
 * @param {Array} stops - No programadas: [{ id, name }]
 * @param {Array} [programmed] - Programadas: [{ id, name, minutes }]
 * @param {Date} [shiftEnd] - Fin del turno
 * @param {Date} [now] - Hora actual
 */
const StopPicker = ({ visible, onClose, stops, programmed = [], shiftEnd = null, now = new Date(), busy, onSelect }) => {
  const styles = useStyles(makeStyles)
  const insets = useSafeAreaInsets()
  const [search, setSearch] = useState('')

  const programmedShown = programmed.filter((stop) => matchesWords(stop.name, search))
  const unprogrammedShown = stops.filter((stop) => matchesWords(stop.name, search))

  const close = () => {
    setSearch('')
    onClose()
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <Pressable style={styles.backdrop} onPress={busy ? undefined : close}>
        {/* Toque dentro de la hoja: no cierra */}
        <Pressable style={[styles.sheet, { paddingBottom: navInsetOf(insets) + 16 }]} onPress={() => {}}>
          <View style={styles.handle} />
          <Text style={styles.title}>Registrar parada</Text>
          <Text style={styles.text}>
            ¿Qué detuvo el trabajo? La parada empieza ahora; cuando se resuelva, toca «Terminar parada».
          </Text>
          {programmed.length + stops.length > 5 ? <SearchInput placeholder="Buscar parada..." delay={150} onSearch={setSearch} /> : null}
          <ScrollView contentContainerStyle={{ gap: 10 }} keyboardShouldPersistTaps="handled">
            <Text style={styles.group}>
              PARADAS PROGRAMADAS ({programmed.length}) · terminan solas con su duración
            </Text>
            {programmedShown.length ? (
              programmedShown.map((stop) => {
                const late = !!shiftEnd && new Date(now.getTime() + stop.minutes * 60000) > shiftEnd
                return (
                  <Pressable
                    key={`programmed-${stop.id}`}
                    style={({ pressed }) => [styles.option, (pressed || busy || late) && { opacity: late ? 0.45 : 0.7 }]}
                    onPress={() => onSelect(stop.id)}
                    disabled={busy || late}
                    accessibilityRole="button"
                  >
                    <Feather name="clock" size={20} color="#0934a8" />
                    <View style={{ flex: 1, justifyContent: 'center' }}>
                      <Text style={styles.optionName}>{stop.name}</Text>
                      {late ? <Text style={styles.empty}>Terminaría después del fin del turno</Text> : null}
                    </View>
                    <Text style={styles.minutes}>{stop.minutes} min</Text>
                  </Pressable>
                )
              })
            ) : (
              <Text style={styles.empty}>{programmed.length ? 'Ninguna coincide con la búsqueda.' : 'No hay paradas de este tipo.'}</Text>
            )}
            <Text style={styles.group}>
              PARADAS NO PROGRAMADAS ({stops.length}) · se terminan con «Terminar parada»
            </Text>
            {unprogrammedShown.length ? (
              unprogrammedShown.map((stop) => (
                <Pressable
                  key={stop.id}
                  style={({ pressed }) => [styles.option, (pressed || busy) && { opacity: 0.7 }]}
                  onPress={() => onSelect(stop.id)}
                  disabled={busy}
                  accessibilityRole="button"
                >
                  <Feather name="pause-circle" size={20} color="#856404" />
                  <Text style={styles.optionText}>{stop.name}</Text>
                  <Feather name="chevron-right" size={18} color="#94a3b8" />
                </Pressable>
              ))
            ) : (
              <Text style={styles.empty}>{stops.length ? 'Ninguna coincide con la búsqueda.' : 'No hay paradas de este tipo.'}</Text>
            )}
          </ScrollView>
          <Pressable style={styles.cancel} onPress={close} disabled={busy} accessibilityRole="button">
            <Text style={styles.cancelText}>Cancelar</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  )
}

export default StopPicker
