import { useMemo, useState } from 'react'
import { ActivityIndicator, FlatList, Modal, Pressable, Text, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Feather from '@expo/vector-icons/Feather'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { navInsetOf } from '../../theme/layout'

/**
 * Hoja desde abajo para elegir un elemento de una lista con buscador (los modales "Asociar marca / categoría /
 * subcategoría" de la web, en una sola pantalla: tocar la opción ya asocia).
 *
 * @param {Array<{ id, name }>} options
 * @param {boolean} [loading]
 * @param {string} [empty] - Texto cuando no hay opciones
 * @param {*} [selectedId] - Opción actual: sale marcada con una palomita
 * @param {Function} [tone] - (opción) => 'success'|'info'|'warning'|'danger': pinta la opción con el color de su estado
 */
const makeStyles = (t) => ({
  backdrop: { flex: 1, backgroundColor: t.overlay, justifyContent: 'flex-end' },
  sheet: { backgroundColor: t.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 10, maxHeight: '80%' },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: t.gray300, marginBottom: 12 },
  title: { fontFamily: font.montserratBold, fontSize: 17, color: t.textEmphasis, paddingHorizontal: 20 },
  subtitle: { fontFamily: font.inter, fontSize: 13, color: t.textMuted, marginTop: 2, paddingHorizontal: 20 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 20,
    marginTop: 14,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: t.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    minHeight: 48,
    backgroundColor: t.isDark ? t.tertiaryBg : t.gray50,
  },
  input: { flex: 1, fontFamily: font.inter, fontSize: 15, color: t.textEmphasis, paddingVertical: 8 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 20, borderTopWidth: 1, borderTopColor: t.border },
  optionIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: t.tertiaryBg },
  optionText: { flex: 1, fontFamily: font.interSemi, fontSize: 15, color: t.text },
  empty: { fontFamily: font.inter, fontSize: 14, color: t.textMuted, textAlign: 'center', padding: 24 },
  cancel: { alignItems: 'center', justifyContent: 'center', minHeight: 48, marginHorizontal: 20, marginTop: 12, borderRadius: 14, backgroundColor: t.danger },
  cancelText: { fontFamily: font.poppinsSemi, fontSize: 15, color: t.onBrand },
})

const toneOf = (theme, tone) => {
  switch (tone) {
    case 'success':
      return { bg: theme.successSoft, fg: theme.successDark }
    case 'info':
      return { bg: theme.infoSoft, fg: theme.isDark ? theme.blue : theme.blueAccent }
    case 'danger':
      return { bg: theme.dangerSoft, fg: theme.dangerDark }
    case 'warning':
      return { bg: theme.warningSoft, fg: theme.warningDark }
    default:
      return { bg: theme.tertiaryBg, fg: theme.navyText }
  }
}

const PickerSheet = ({ visible, onClose, title, subtitle, icon = 'tag', options = [], loading = false, empty = 'No hay opciones disponibles', onSelect, selectedId, tone }) => {
  const insets = useSafeAreaInsets()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const [query, setQuery] = useState('')

  const filtered = useMemo(() => {
    const text = query.trim().toLowerCase()
    return text ? options.filter((option) => String(option.name).toLowerCase().includes(text)) : options
  }, [options, query])

  const close = () => {
    setQuery('')
    onClose()
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={close}>
        <Pressable style={[styles.sheet, { paddingBottom: navInsetOf(insets) + 8 }]}>
          <View style={styles.grabber} />
          <Text style={styles.title}>{title}</Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
          {options.length > 6 ? (
            <View style={styles.search}>
              <Feather name="search" size={18} color={theme.gray500} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Buscar..."
                placeholderTextColor={theme.gray400}
                style={styles.input}
                autoCorrect={false}
              />
            </View>
          ) : (
            <View style={{ height: 10 }} />
          )}
          {loading ? (
            <ActivityIndicator color={theme.navy} style={{ paddingVertical: 24 }} />
          ) : (
            <FlatList
              data={filtered}
              keyExtractor={(item) => String(item.id)}
              keyboardShouldPersistTaps="handled"
              ListEmptyComponent={<Text style={styles.empty}>{empty}</Text>}
              renderItem={({ item }) => (
                <Pressable
                  style={[styles.option, selectedId !== undefined && item.id === selectedId && { backgroundColor: toneOf(theme, tone?.(item)).bg }]}
                  onPress={() => {
                    close()
                    onSelect(item)
                  }}
                >
                  <View style={styles.optionIcon}>
                    <Feather name={icon} size={17} color={theme.gray700} />
                  </View>
                  <Text style={[styles.optionText, tone && { color: toneOf(theme, tone(item)).fg }]}>{item.name}</Text>
                  {selectedId !== undefined && item.id === selectedId ? <Feather name="check" size={18} color={toneOf(theme, tone?.(item)).fg} /> : <Feather name="chevron-right" size={18} color={theme.gray400} />}
                </Pressable>
              )}
            />
          )}
          <Pressable style={styles.cancel} onPress={close}>
            <Text style={styles.cancelText}>Cerrar</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  )
}

export default PickerSheet
