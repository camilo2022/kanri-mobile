import { Pressable, ScrollView, Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useStyles, useTheme } from '../theme/ThemeContext'
import { font } from '../theme/fonts'
import { radius } from '../theme/layout'

/**
 * Botón «Filtros» (el embudo junto al buscador de la web) y fichas de lo que está aplicado (el globo «Filtros
 * aplicados»: en el celular no hay cursor, así que se ven siempre bajo el buscador). Reciben lo de useListFilters.
 */
const makeStyles = (t) => ({
  buttonActive: { borderColor: t.blue, backgroundColor: t.infoSoft },
  badge: { position: 'absolute', top: -6, right: -6, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center', backgroundColor: t.blue },
  badgeText: { fontFamily: font.interBold, fontSize: 11, color: t.onBrand },
  row: { gap: 8, paddingVertical: 2, paddingRight: 8, alignItems: 'center' },
  chip: { flexDirection: 'row', alignItems: 'center', height: 38, maxWidth: 260, borderRadius: radius.chip, backgroundColor: t.infoSoft, paddingLeft: 14 },
  chipBody: { flexShrink: 1, height: 38, justifyContent: 'center' },
  chipText: { fontFamily: font.interSemi, fontSize: 12, color: t.navyText },
  chipLabel: { fontFamily: font.inter },
  remove: { width: 36, height: 38, alignItems: 'center', justifyContent: 'center' },
  clear: { height: 38, justifyContent: 'center', paddingHorizontal: 10 },
  clearText: { fontFamily: font.poppinsSemi, fontSize: 13, color: t.danger },
})

/** @param {Object} style - estilo del botón vecino (ordenar), para que queden iguales */
export const FilterButton = ({ filters, style }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const count = Object.keys(filters.applied).length
  return (
    <Pressable
      style={[style, count > 0 && styles.buttonActive]}
      onPress={filters.open}
      accessibilityRole="button"
      accessibilityLabel={count > 0 ? `Filtros, ${count} aplicado${count === 1 ? '' : 's'}` : 'Filtros'}
    >
      <Feather name="filter" size={20} color={count > 0 ? theme.navyText : theme.gray700} />
      {count > 0 ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{count}</Text>
        </View>
      ) : null}
    </Pressable>
  )
}

export const ActiveFilters = ({ filters }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const { applied, options } = filters
  if (Object.keys(applied).length === 0) return null

  const chips = [
    ...filters.toggles.filter((toggle) => applied[toggle.key]).map((toggle) => ({ key: toggle.key, label: toggle.label })),
    ...filters.fields
      .filter((field) => applied[field.key])
      .map((field) => {
        const names = (options[field.key] ?? []).filter((option) => applied[field.key].includes(option.value)).map((option) => option.label)
        return { key: field.key, label: field.label, value: names.length > 1 ? `${names[0]} +${names.length - 1}` : names[0] }
      }),
  ]

  const remove = (key) => filters.apply(Object.fromEntries(Object.entries(applied).filter(([item]) => item !== key)))

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.row}>
      {chips.map((chip) => (
        <View key={chip.key} style={styles.chip}>
          <Pressable style={styles.chipBody} onPress={filters.open} accessibilityRole="button">
            <Text style={styles.chipText} numberOfLines={1}>
              {chip.value ? <Text style={styles.chipLabel}>{chip.label}: </Text> : null}
              {chip.value ?? chip.label}
            </Text>
          </Pressable>
          <Pressable style={styles.remove} onPress={() => remove(chip.key)} accessibilityRole="button" accessibilityLabel={`Quitar filtro ${chip.label}`}>
            <Feather name="x" size={15} color={theme.navyText} />
          </Pressable>
        </View>
      ))}
      <Pressable style={styles.clear} onPress={() => filters.apply({})} accessibilityRole="button" accessibilityLabel="Limpiar filtros">
        <Text style={styles.clearText}>Limpiar</Text>
      </Pressable>
    </ScrollView>
  )
}
