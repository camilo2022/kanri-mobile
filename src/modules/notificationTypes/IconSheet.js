import { useMemo, useState } from 'react'
import { FlatList, Modal, Pressable, Text, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { radius, navInsetOf } from '../../theme/layout'
import Button from '../../components/Button'
import NavIcon from '../../components/NavIcon'
import { faIconNames } from '../../utils/icons'
import { colorOf } from './notificationTypesModel'

/**
 * Selector de ícono (IconPicker de la web): hoja desde abajo con buscador y una rejilla con los íconos de Font Awesome 5
 * (los mismos nombres 'FaBell', 'FaClipboardCheck'… que usa la web). El elegido se pinta con el color de la alerta.
 */
const COLUMNS = 5

const makeStyles = (t) => ({
  backdrop: { flex: 1, backgroundColor: t.overlay, justifyContent: 'flex-end' },
  sheet: { backgroundColor: t.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, height: '80%', paddingTop: 10 },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: t.gray300, marginBottom: 12 },
  title: { fontFamily: font.montserratBold, fontSize: 17, color: t.textEmphasis, paddingHorizontal: 20 },
  subtitle: { fontFamily: font.inter, fontSize: 13, color: t.textMuted, paddingHorizontal: 20, marginTop: 2, marginBottom: 10 },
  search: { marginHorizontal: 20, marginBottom: 8, borderWidth: 1, borderColor: t.border, borderRadius: radius.input, paddingHorizontal: 14, minHeight: 46, fontFamily: font.inter, fontSize: 14, color: t.textEmphasis },
  grid: { paddingHorizontal: 14, paddingBottom: 8 },
  cell: { flex: 1 / COLUMNS, aspectRatio: 1, alignItems: 'center', justifyContent: 'center', margin: 3, borderRadius: radius.input, borderWidth: 1, borderColor: t.border, backgroundColor: t.surfaceAlt },
  cellOn: { borderWidth: 2 },
  empty: { fontFamily: font.inter, color: t.textMuted, padding: 20, textAlign: 'center' },
  footer: { paddingHorizontal: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: t.border },
})

const IconSheet = ({ visible, onClose, value, color, onSelect }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const insets = useSafeAreaInsets()
  const [query, setQuery] = useState('')
  const names = useMemo(() => faIconNames(), [])
  const accent = colorOf(color)

  const filtered = useMemo(() => {
    const text = query.trim().toLowerCase()
    return text ? names.filter((name) => name.toLowerCase().includes(text)) : names
  }, [names, query])

  const close = () => {
    setQuery('')
    onClose()
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={close}>
        <Pressable style={[styles.sheet, { paddingBottom: navInsetOf(insets) + 12 }]}>
          <View style={styles.grabber} />
          <Text style={styles.title}>Ícono de la alerta</Text>
          <Text style={styles.subtitle}>{value ? value.replace(/^Fa/, '') : 'Elige un ícono'}</Text>
          <TextInput value={query} onChangeText={setQuery} placeholder="Buscar ícono (bell, check, truck…)" placeholderTextColor={theme.gray400} style={styles.search} autoCorrect={false} autoCapitalize="none" />
          <FlatList
            data={filtered}
            keyExtractor={(name) => name}
            numColumns={COLUMNS}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.grid}
            initialNumToRender={40}
            maxToRenderPerBatch={40}
            windowSize={7}
            ListEmptyComponent={<Text style={styles.empty}>Sin resultados</Text>}
            renderItem={({ item }) => {
              const active = item === value
              return (
                <Pressable
                  style={[styles.cell, active && [styles.cellOn, { borderColor: accent, backgroundColor: `${accent}22` }]]}
                  onPress={() => {
                    onSelect(item)
                    close()
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={item.replace(/^Fa/, '')}
                >
                  <NavIcon name={item} size={20} color={active ? accent : theme.gray600} />
                </Pressable>
              )
            }}
          />
          <View style={styles.footer}>
            <Button variant="danger" title="Cerrar" onPress={close} />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  )
}

export default IconSheet
