import { useRef, useState } from 'react'
import { FlatList, Modal, Pressable, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Feather from '@expo/vector-icons/Feather'
import { useStyles, useTheme } from '../theme/ThemeContext'
import { font } from '../theme/fonts'
import { radius, size, navInsetOf } from '../theme/layout'
import Button from './Button'
import Dots from './Dots'
import SearchInput from './SearchInput'
import { FieldLabel } from './forms'
import { useErrorReveal } from './FormScreen'

/**
 * Select que busca en el servidor mientras se escribe (el AsyncSelect de la web), para listas grandes que no conviene
 * traer completas: usuarios, empleados, clientes. Se ve y se abre como `SelectField`.
 *
 * @param {{ value, label }|null} [current] - Opción que ya tiene el registro
 * @param {Function} search - (texto) => Promise<[{ value, label }]>
 * @param {Function} onChange - (valor) => void
 */
const makeStyles = (t) => ({
  group: { marginBottom: 16 },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: t.surfaceAlt,
    borderWidth: 1.5,
    borderColor: t.border,
    borderRadius: radius.button,
    paddingHorizontal: 14,
    minHeight: size.input,
  },
  invalid: { borderColor: t.danger },
  disabled: { opacity: 0.6 },
  value: { flex: 1, fontFamily: font.montserrat, fontSize: 15, color: t.textEmphasis },
  placeholder: { color: t.gray400 },
  feedback: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  feedbackText: { flexShrink: 1, fontFamily: font.inter, fontSize: 12, color: t.danger },
  backdrop: { flex: 1, backgroundColor: t.overlay, justifyContent: 'flex-end' },
  sheet: { backgroundColor: t.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, height: '80%', paddingTop: 10 },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: t.gray300, marginBottom: 12 },
  title: { fontFamily: font.montserratBold, fontSize: 17, color: t.textEmphasis, paddingHorizontal: 20, marginBottom: 10 },
  search: { paddingHorizontal: 16, marginBottom: 10 },
  option: { minHeight: 52, paddingVertical: 14, paddingHorizontal: 20, borderTopWidth: 1, borderTopColor: t.border, flexDirection: 'row', alignItems: 'center', gap: 8 },
  optionOn: { backgroundColor: t.blue, borderTopColor: t.blue },
  optionText: { flex: 1, fontFamily: font.montserrat, fontSize: 14, color: t.text },
  optionTextOn: { color: t.onBrand, fontFamily: font.montserratSemi },
  empty: { fontFamily: font.inter, color: t.textMuted, padding: 20, textAlign: 'center' },
  footer: { paddingHorizontal: 16, paddingTop: 10, borderTopWidth: 1, borderTopColor: t.border },
})

const same = (a, b) => a !== null && a !== undefined && b !== null && b !== undefined && String(a) === String(b)

const SearchSelectField = ({ icon, label, required, errors = [], value, current = null, search, onChange, placeholder = 'Seleccione...', clearable = false, disabled = false }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const insets = useSafeAreaInsets()
  const [open, setOpen] = useState(false)
  const [picked, setPicked] = useState(null)
  const [state, setState] = useState({ loading: false, options: [], error: null })
  const request = useRef(0)
  const groupRef = useRef(null)
  useErrorReveal(groupRef, errors)
  const selected = [picked, current].find((option) => same(option?.value, value)) ?? null

  const load = async (text) => {
    const id = ++request.current
    setState((previous) => ({ ...previous, loading: true }))
    try {
      const options = await search(text)
      if (id === request.current) setState({ loading: false, options, error: null })
    } catch (error) {
      if (id === request.current) setState({ loading: false, options: [], error: error?.error?.message ?? error?.message ?? 'No se pudieron cargar los datos' })
    }
  }

  const show = () => {
    setOpen(true)
    load('')
  }

  const pick = (option) => {
    setPicked(option)
    onChange(option.value)
    setOpen(false)
  }

  return (
    <View ref={groupRef} collapsable={false} style={styles.group}>
      <FieldLabel icon={icon} label={label} required={required} />
      <Pressable style={[styles.box, errors.length > 0 && styles.invalid, disabled && styles.disabled]} onPress={disabled ? undefined : show} accessibilityRole="button" accessibilityLabel={label}>
        <Text style={[styles.value, !selected && styles.placeholder]} numberOfLines={1}>
          {selected?.label ?? placeholder}
        </Text>
        {clearable && selected && !disabled ? (
          <Pressable onPress={() => onChange(null)} hitSlop={10} accessibilityLabel={`Quitar ${label}`}>
            <Feather name="x" size={16} color={theme.gray500} />
          </Pressable>
        ) : null}
        <Feather name="chevron-down" size={16} color={theme.gray500} />
      </Pressable>
      {errors.map((message, index) => (
        <View key={index} style={styles.feedback}>
          <Feather name="alert-circle" size={13} color={theme.danger} />
          <Text style={styles.feedbackText}>{message}</Text>
        </View>
      ))}

      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)} statusBarTranslucent>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <Pressable style={[styles.sheet, { paddingBottom: navInsetOf(insets) + 12 }]}>
            <View style={styles.grabber} />
            <Text style={styles.title}>{label}</Text>
            <View style={styles.search}>
              <SearchInput placeholder="Buscar..." onSearch={load} />
            </View>
            <FlatList
              style={{ flex: 1 }}
              data={state.loading ? [] : state.options}
              keyExtractor={(option) => String(option.value)}
              keyboardShouldPersistTaps="handled"
              ListEmptyComponent={
                state.loading ? (
                  <View style={{ alignItems: 'center', padding: 24 }}>
                    <Dots />
                  </View>
                ) : (
                  <Text style={styles.empty}>{state.error ?? 'Sin resultados'}</Text>
                )
              }
              renderItem={({ item }) => {
                const active = same(item.value, value)
                return (
                  <Pressable style={[styles.option, active && styles.optionOn]} onPress={() => pick(item)}>
                    <Text style={[styles.optionText, active && styles.optionTextOn]}>{item.label}</Text>
                    {active ? <Feather name="check" size={16} color={theme.onBrand} /> : null}
                  </Pressable>
                )
              }}
            />
            <View style={styles.footer}>
              <Button variant="danger" title="Cerrar" onPress={() => setOpen(false)} />
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  )
}

export default SearchSelectField
