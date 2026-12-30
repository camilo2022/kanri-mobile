import { useMemo, useState } from 'react'
import { ActivityIndicator, FlatList, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Feather from '@expo/vector-icons/Feather'
import useKeyboard from '../hooks/useKeyboard'
import { useStyles, useTheme } from '../theme/ThemeContext'
import { font } from '../theme/fonts'
import { radius, size, navInsetOf } from '../theme/layout'
import Button from './Button'
import FormScreen from './FormScreen'
import SearchInput from './SearchInput'
import { SwitchField, normalizeSearch } from './forms'

/**
 * Hoja de filtros de un listado (FilterPanel de la web, el panel lateral) con el patrón móvil: primero los campos y, al
 * tocar uno, sus opciones con buscador y casillas en la misma hoja. Nada se aplica hasta tocar «Filtrar».
 *
 * @param {string} title - 'Filtrar Productos'
 * @param {Object} filters - lo que devuelve useListFilters
 */
const makeStyles = (t) => ({
  backdrop: { flex: 1, backgroundColor: t.overlay, justifyContent: 'flex-end' },
  sheet: { backgroundColor: t.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingTop: 10, maxHeight: '88%' },
  sheetOptions: { height: '88%' }, // alto fijo: la hoja no salta al escribir en el buscador
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: t.gray300, marginBottom: 6 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: size.touch, paddingHorizontal: 16, marginBottom: 6 },
  title: { flex: 1, fontFamily: font.montserratBold, fontSize: 17, color: t.textEmphasis },
  iconButton: { width: size.touch, height: size.touch, alignItems: 'center', justifyContent: 'center' },
  body: { paddingHorizontal: 16, paddingBottom: 12, gap: 8 },
  field: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, paddingHorizontal: 14, paddingVertical: 8, borderWidth: 1, borderColor: t.border, borderRadius: radius.input },
  fieldError: { borderColor: t.danger },
  fieldText: { flex: 1, gap: 2 },
  fieldLabel: { fontFamily: font.interSemi, fontSize: 15, color: t.text },
  fieldValues: { fontFamily: font.inter, fontSize: 12, color: t.navyText },
  error: { fontFamily: font.inter, fontSize: 12, color: t.danger },
  count: { minWidth: 24, height: 24, borderRadius: 12, paddingHorizontal: 7, alignItems: 'center', justifyContent: 'center', backgroundColor: t.blue },
  countText: { fontFamily: font.interBold, fontSize: 12, color: t.onBrand },
  search: { paddingHorizontal: 16, paddingBottom: 8 },
  options: { flex: 1 },
  option: { minHeight: 52, paddingVertical: 10, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', gap: 14, borderTopWidth: 1, borderTopColor: t.border },
  optionText: { flex: 1, fontFamily: font.montserrat, fontSize: 15, color: t.text },
  optionTextOn: { fontFamily: font.montserratSemi, color: t.textEmphasis },
  check: { width: 24, height: 24, borderRadius: 6, borderWidth: 1.5, borderColor: t.gray400, alignItems: 'center', justifyContent: 'center' },
  checkOn: { backgroundColor: t.blue, borderColor: t.blue },
  waiting: { flex: 1, alignItems: 'center', paddingTop: 40 },
  empty: { fontFamily: font.inter, fontSize: 14, color: t.textMuted, padding: 24, textAlign: 'center' },
  clear: { alignSelf: 'center', minHeight: size.touch, justifyContent: 'center', paddingHorizontal: 16 },
  clearText: { fontFamily: font.poppinsSemi, fontSize: 14, color: t.danger },
  footer: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 10, borderTopWidth: 1, borderTopColor: t.border },
  button: { flex: 1 },
})

// Errores del 422 de un campo: `filters.color` y `filters.color.0`
const messagesOf = (errors, key) =>
  Object.keys(errors)
    .filter((item) => item === `filters.${key}` || item.startsWith(`filters.${key}.`))
    .flatMap((item) => errors[item])

const Sheet = ({ title, filters }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const insets = useSafeAreaInsets()
  const keyboard = useKeyboard()
  const { fields, toggles, options, errors } = filters
  const [draft, setDraft] = useState(filters.applied)
  const [openKey, setOpenKey] = useState(null)
  const [search, setSearch] = useState('')

  const field = fields.find((item) => item.key === openKey)
  const list = options[openKey]

  // Todas las palabras escritas deben estar en la opción, sin importar tildes ni mayúsculas
  const shown = useMemo(() => {
    const words = normalizeSearch(search).split(' ').filter(Boolean)
    return (list ?? []).filter((option) => words.every((word) => normalizeSearch(option.label).includes(word)))
  }, [list, search])

  const openField = (key) => {
    setSearch('')
    setOpenKey(key)
    filters.loadOptions(key)
  }
  const back = () => setOpenKey(null)

  const setValue = (key, value) =>
    setDraft((prev) => {
      const next = { ...prev, [key]: value }
      if (!value || value.length === 0) delete next[key]
      return next
    })

  const toggleOption = (value) => {
    const values = draft[openKey] ?? []
    setValue(openKey, values.includes(value) ? values.filter((item) => item !== value) : [...values, value])
  }

  return (
    <Modal visible transparent animationType="slide" onRequestClose={field ? back : filters.close} statusBarTranslucent>
      <FormScreen sheet contentStyle={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={filters.close} accessibilityLabel="Cerrar filtros" />
        <View style={[styles.sheet, field && styles.sheetOptions, { paddingBottom: keyboard.open ? 12 : navInsetOf(insets) + 12 }]}>
          <View style={styles.grabber} />
          <View style={styles.header}>
            {field ? (
              <Pressable style={styles.iconButton} onPress={back} accessibilityRole="button" accessibilityLabel="Volver a los filtros">
                <Feather name="arrow-left" size={22} color={theme.gray700} />
              </Pressable>
            ) : (
              <Feather name="filter" size={18} color={theme.navyText} />
            )}
            <Text style={styles.title} numberOfLines={1}>
              {field ? field.label : title}
            </Text>
            <Pressable style={styles.iconButton} onPress={filters.close} accessibilityRole="button" accessibilityLabel="Cerrar">
              <Feather name="x" size={22} color={theme.gray700} />
            </Pressable>
          </View>

          {field ? (
            <>
              <View style={styles.search}>
                <SearchInput key={openKey} placeholder="Buscar..." onSearch={setSearch} delay={150} />
              </View>
              {list ? (
                <FlatList
                  style={styles.options}
                  data={shown}
                  extraData={draft}
                  keyExtractor={(item) => String(item.value)}
                  keyboardShouldPersistTaps="handled"
                  ListEmptyComponent={<Text style={styles.empty}>Sin resultados</Text>}
                  renderItem={({ item }) => {
                    const active = (draft[openKey] ?? []).includes(item.value)
                    return (
                      <Pressable style={styles.option} onPress={() => toggleOption(item.value)} accessibilityRole="checkbox" accessibilityState={{ checked: active }}>
                        <View style={[styles.check, active && styles.checkOn]}>{active ? <Feather name="check" size={15} color={theme.onBrand} /> : null}</View>
                        <Text style={[styles.optionText, active && styles.optionTextOn]}>{item.label}</Text>
                      </Pressable>
                    )
                  }}
                />
              ) : (
                <View style={styles.waiting}>
                  <ActivityIndicator color={theme.navyText} />
                </View>
              )}
            </>
          ) : (
            <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
              {[].concat(errors.filters ?? []).map((message) => (
                <Text key={message} style={styles.error}>
                  {message}
                </Text>
              ))}
              {toggles.map((toggle) => (
                <SwitchField key={toggle.key} label={toggle.label} value={!!draft[toggle.key]} onValueChange={(value) => setValue(toggle.key, value)} />
              ))}
              {fields.map((item) => {
                const selected = draft[item.key] ?? []
                const messages = messagesOf(errors, item.key)
                return (
                  <Pressable key={item.key} style={[styles.field, messages.length > 0 && styles.fieldError]} onPress={() => openField(item.key)} accessibilityRole="button">
                    <View style={styles.fieldText}>
                      <Text style={styles.fieldLabel}>{item.label}</Text>
                      {selected.length > 0 ? (
                        <Text style={styles.fieldValues} numberOfLines={2}>
                          {(options[item.key] ?? [])
                            .filter((option) => selected.includes(option.value))
                            .map((option) => option.label)
                            .join(', ')}
                        </Text>
                      ) : null}
                      {messages.map((message, index) => (
                        <Text key={index} style={styles.error}>
                          {message}
                        </Text>
                      ))}
                    </View>
                    {selected.length > 0 ? (
                      <View style={styles.count}>
                        <Text style={styles.countText}>{selected.length}</Text>
                      </View>
                    ) : null}
                    <Feather name="chevron-right" size={18} color={theme.gray500} />
                  </Pressable>
                )
              })}
              {Object.keys(draft).length > 0 ? (
                <Pressable style={styles.clear} onPress={() => setDraft({})} accessibilityRole="button">
                  <Text style={styles.clearText}>Quitar filtros</Text>
                </Pressable>
              ) : null}
            </ScrollView>
          )}

          <View style={styles.footer}>
            <Button title={field ? 'Volver' : 'Cancelar'} variant="light" style={styles.button} onPress={field ? back : filters.close} />
            <Button title="Filtrar" icon="filter" variant="save" style={styles.button} onPress={() => filters.apply(draft)} />
          </View>
        </View>
      </FormScreen>
    </Modal>
  )
}

// Se monta al abrir: el borrador arranca siempre con lo aplicado
const FilterSheet = ({ title, filters }) => (filters.visible ? <Sheet title={title} filters={filters} /> : null)

export default FilterSheet
