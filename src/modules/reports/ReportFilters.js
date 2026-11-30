import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import ActionSheet from '../../components/ActionSheet'
import { DateField } from '../../components/forms'
import MultiSelectField from '../../components/MultiSelectField'

/**
 * "Filtros aplicables" de la web. Los filtros se agregan desde una hoja ("Agregar filtro"), igual que el menú de la
 * web, y cada uno se puede quitar (salvo los que vienen visibles por defecto).
 * Los filtros de lista son selección múltiple; los de fecha son un rango "desde / hasta".
 * Es un acordeón y arranca cerrado: con varios filtros visibles empujaban el resultado fuera de la pantalla. Cerrado
 * solo se ve la cabecera; el error de validación y el aviso de origen requerido se muestran siempre.
 *
 * @param {Object} state - Lo que devuelve useReport()
 * @param {string|string[]} [error] - Error de validación del backend para los filtros (422)
 */
const makeStyles = (t) => ({
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headOpen: { marginBottom: 12 },
  sectionText: { flex: 1, fontFamily: font.interBold, fontSize: 11, letterSpacing: 0.8, color: t.gray500 },
  actions: { flexDirection: 'row', marginBottom: 12 },
  badge: { backgroundColor: t.infoSoft, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  badgeText: { fontFamily: font.interBold, fontSize: 11, color: t.navyText },
  addButton: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, borderWidth: 1, borderColor: t.border, backgroundColor: t.tertiaryBg },
  addText: { fontFamily: font.poppinsSemi, fontSize: 13, color: t.navyText },
  disabled: { opacity: 0.4 },
  note: { fontFamily: font.inter, fontSize: 13, color: t.textMuted, marginBottom: 8 },
  error: { fontFamily: font.inter, fontSize: 12, color: t.danger, marginBottom: 8 },
  removeRow: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', marginBottom: 14 },
  removeText: { fontFamily: font.inter, fontSize: 12, color: t.gray500 },
  dates: { flexDirection: 'row', gap: 10 },
  dateItem: { flex: 1 },
})

const ReportFilters = ({ state, error }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const [adding, setAdding] = useState(false)
  const [open, setOpen] = useState(false)
  const blocked = state.contextRequired
  const canAdd = !blocked && state.availableFilterKeys.length > 0
  const message = Array.isArray(error) ? error[0] : error

  return (
    <View>
      <Pressable
        style={[styles.head, open && styles.headOpen]}
        onPress={() => setOpen((value) => !value)}
        accessibilityRole="button"
        accessibilityLabel="Filtros aplicables"
        accessibilityState={{ expanded: open }}
      >
        <Text style={styles.sectionText}>FILTROS APLICABLES</Text>
        {state.visibleFilterKeys.length > 0 ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{state.visibleFilterKeys.length} visibles</Text>
          </View>
        ) : null}
        <Feather name={open ? 'chevron-up' : 'chevron-down'} size={18} color={theme.gray500} />
      </Pressable>

      {message ? <Text style={styles.error}>{message}</Text> : null}

      {blocked ? <Text style={styles.note}>Selecciona primero el origen de la información para usar los filtros.</Text> : null}

      {open ? (
        <View style={styles.actions}>
          <Pressable style={[styles.addButton, !canAdd && styles.disabled]} onPress={() => setAdding(true)} disabled={!canAdd}>
            <Feather name="sliders" size={15} color={theme.navyText} />
            <Text style={styles.addText}>Agregar filtro</Text>
          </Pressable>
        </View>
      ) : null}

      {open && !blocked && state.visibleFilterKeys.length === 0 ? (
        <Text style={styles.note}>No hay filtros agregados. Toca “Agregar filtro” para limitar la información.</Text>
      ) : null}

      {open && !blocked
        ? state.visibleFilterKeys.map((key) => {
            const item = state.filters[key]
            if (!item) return null
            const isDefault = item.show_by_default === true
            const value = state.selectedFilters[key]

            return (
              <View key={key}>
                {item.type === 'date_range' ? (
                  <View style={styles.dates}>
                    <View style={styles.dateItem}>
                      <DateField
                        label={`${item.label}: desde`}
                        value={value?.from || ''}
                        onChange={(date) => state.changeDateRange(key, 'from', date)}
                      />
                    </View>
                    <View style={styles.dateItem}>
                      <DateField
                        label={`${item.label}: hasta`}
                        value={value?.to || ''}
                        onChange={(date) => state.changeDateRange(key, 'to', date)}
                      />
                    </View>
                  </View>
                ) : (
                  <MultiSelectField
                    label={item.label}
                    value={Array.isArray(value) ? value : []}
                    options={state.filterOptions(key)}
                    placeholder="Selecciona una o varias opciones"
                    onChange={(values) => state.changeFilter(key, values)}
                  />
                )}

                {!isDefault ? (
                  <Pressable style={styles.removeRow} onPress={() => state.removeFilter(key)}>
                    <Feather name="x" size={14} color={theme.gray500} />
                    <Text style={styles.removeText}>Quitar filtro</Text>
                  </Pressable>
                ) : null}
              </View>
            )
          })
        : null}

      <ActionSheet
        visible={adding}
        onClose={() => setAdding(false)}
        title="Agregar filtro"
        subtitle="Elige los filtros que quieres aplicar"
        actions={state.availableFilterKeys.map((key) => ({
          icon: 'plus',
          label: state.filters[key].label,
          onPress: () => {
            state.addFilter(key)
            setAdding(false)
          },
        }))}
      />
    </View>
  )
}

export default ReportFilters
