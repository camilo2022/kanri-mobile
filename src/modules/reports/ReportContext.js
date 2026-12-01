import { Pressable, Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { SelectField } from '../../components/forms'

/**
 * "Origen de la información" (el contexto de la web: por ejemplo, elegir primero la orden y luego la ficha). Cada
 * nivel de la jerarquía es un selector; si el nivel elegido tiene hijos aparece un botón para pasar al siguiente.
 * Los niveles que todavía no se pueden usar no se muestran, igual que en la web.
 *
 * @param {Object} state - Lo que devuelve useReport()
 */
const makeStyles = (t) => ({
  nextButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: t.border,
    backgroundColor: t.tertiaryBg,
    marginBottom: 8,
  },
  nextText: { fontFamily: font.poppinsSemi, fontSize: 13, color: t.navyText },
})

const ReportContext = ({ state }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const { hierarchy, contextSelections, contextLevel } = state
  const levels = Math.min(contextLevel + 1, hierarchy.length)

  return (
    <View>
      {Array.from({ length: levels }, (_, level) => {
        const item = hierarchy[level]
        const options = state.contextOptions(level)
        const selected = contextSelections[level] ?? null
        const next = hierarchy[level + 1]
        const hasChildren = !!selected && !!next && Array.isArray(selected[next.data]) && selected[next.data].length > 0

        return (
          <View key={item.key ?? level}>
            <SelectField
              label={item.label}
              value={selected?.id ?? null}
              options={options.map((option) => ({ label: item.data === 'collections' ? `${option.name} - ${option.description ?? ''}` : option.name, value: option.id }))}
              placeholder="Seleccionar..."
              clearable
              onChange={(value) => {
                const chosen = options.find((option) => option.id === value)
                state.selectContext(level, value === null || value === undefined ? null : chosen)
              }}
            />
            {hasChildren ? (
              <Pressable style={styles.nextButton} onPress={() => state.goToContextLevel(level + 1)}>
                <Feather name="corner-down-right" size={16} color={theme.navyText} />
                <Text style={styles.nextText}>Seleccionar {next.label.toLowerCase()}</Text>
              </Pressable>
            ) : null}
          </View>
        )
      })}
    </View>
  )
}

export default ReportContext
