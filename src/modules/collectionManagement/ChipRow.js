import { Pressable, ScrollView, Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'

/**
 * Fila horizontal de fichas para navegar Marca → Categoría → Subcategoría (las pestañas "pills" de la web). Cada
 * ficha puede mostrar un conteo y, al final, hay un "+" para asociar una nueva. La activa va en navy, como FilterChips.
 *
 * @param {Array<{ value: any, label: string, count?: number, alert?: boolean }>} options - `alert` marca la ficha con
 *   el ícono rojo de la web ("tiene fichas técnicas con errores pendientes por corregir")
 * @param {Function} [onAdd] - Si viene, muestra el botón "+" al final
 */
const makeStyles = (t) => ({
  row: { gap: 8, paddingVertical: 2, paddingRight: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    height: 40,
    borderRadius: 999,
    backgroundColor: t.surface,
    borderWidth: 1,
    borderColor: t.border,
  },
  active: { backgroundColor: t.navy, borderColor: t.navy },
  alert: { backgroundColor: t.dangerSoft, borderColor: t.danger },
  text: { fontFamily: font.poppinsSemi, fontSize: 13, color: t.gray600 },
  textActive: { color: t.onBrand },
  count: { minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: t.tertiaryBg },
  countActive: { backgroundColor: t.onBrandBorder },
  countText: { fontFamily: font.interBold, fontSize: 11, color: t.gray700 },
  countTextActive: { color: t.onBrand },
  add: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: t.navyText,
    backgroundColor: t.infoSoft,
  },
})

const ChipRow = ({ options, value, onChange, onAdd, addLabel = 'Asociar' }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} keyboardShouldPersistTaps="handled">
      {options.map((option) => {
        const active = String(option.value) === String(value)
        return (
          <Pressable
            key={String(option.value)}
            style={[styles.chip, option.alert && styles.alert, active && styles.active]}
            onPress={() => onChange(option.value)}
            accessibilityHint={option.alert ? 'Tiene fichas técnicas con errores pendientes por corregir' : undefined}
          >
            {option.alert ? <Feather name="alert-octagon" size={15} color={active ? theme.onBrand : theme.danger} /> : null}
            <Text style={[styles.text, active && styles.textActive]} numberOfLines={1}>
              {option.label}
            </Text>
            {option.count !== undefined ? (
              <View style={[styles.count, active && styles.countActive]}>
                <Text style={[styles.countText, active && styles.countTextActive]}>{option.count}</Text>
              </View>
            ) : null}
          </Pressable>
        )
      })}
      {onAdd ? (
        <Pressable style={styles.add} onPress={onAdd} accessibilityLabel={addLabel}>
          <Feather name="plus" size={18} color={theme.navyText} />
        </Pressable>
      ) : null}
    </ScrollView>
  )
}

export default ChipRow
