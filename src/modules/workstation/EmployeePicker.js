import { useState } from 'react'
import { Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius } from '../../theme/layout'
import Avatar from '../../components/Avatar'
import PressableScale from '../../components/PressableScale'
import StatusPill from '../../components/StatusPill'
import ActionSheet from '../../components/ActionSheet'
import CardHead from './CardHead'
import SearchInput from '../../components/SearchInput'
import { busyMembers, matchesWords, replacementOf } from './workstationModel'

const makeStyles = (t) => ({
  card: { backgroundColor: t.surface, borderRadius: radius.lg, padding: 16, gap: 14, ...cardShadow },
  label: { fontFamily: font.poppinsSemi, fontSize: 11, letterSpacing: 0.8, color: t.textMuted },
  empty: { fontFamily: font.inter, fontSize: 13, color: t.textMuted, lineHeight: 19 },
  list: { gap: 8 },
  person: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    borderRadius: radius.card,
    borderWidth: 1.5,
    borderColor: t.border,
    backgroundColor: t.surfaceAlt,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  personOn: { borderColor: t.blue, backgroundColor: t.infoSoft },
  personOff: { opacity: 0.55 },
  personBody: { flex: 1, gap: 1 },
  personName: { fontFamily: font.interSemi, fontSize: 14, color: t.text },
  personSub: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  check: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.5, borderColor: t.borderStrong, alignItems: 'center', justifyContent: 'center' },
  replaceBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 52,
    borderRadius: radius.card,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: t.borderStrong,
    paddingHorizontal: 12,
  },
  replaceText: { flex: 1, fontFamily: font.interSemi, fontSize: 13, color: t.navyText },
  checkOn: { backgroundColor: t.blue, borderColor: t.blue },
})

/**
 * Grupo de trabajo para iniciar (bloque GRUPO DE TRABAJO de la web): los empleados del puesto van marcados y se pueden
 * retirar con un toque; los ocupados en otro trabajo no se pueden elegir; los de otros puestos del mismo proceso
 * (`borrowable`) se agregan de refuerzo. El backend valida la capacidad de la regla según cuántos son.
 */
const EmployeePicker = ({ scanned, removed, added, onToggle, replacements = {}, onReplace, busy }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const own = scanned?.employees ?? []
  const busyOnes = scanned?.busy_employees ?? []
  const borrowable = scanned?.borrowable ?? []
  const programmed = !!scanned?.programmed
  // Programado: se elige quién reemplaza a cada ocupado; los libres ya elegidos no se repiten
  const [replacing, setReplacing] = useState(null)
  // Refuerzo: búsqueda por nombre, documento o puesto (como el selector de la web)
  const [search, setSearch] = useState('')
  const busyGroup = busyMembers(scanned)
  const chosen = busyGroup.map((employee) => replacementOf(scanned, replacements, employee)).filter(Boolean)
  const count = programmed
    ? own.length - busyGroup.length + chosen.length
    : own.filter((employee) => !removed.includes(employee.id)).length + added.length

  const person = (employee, selected, disabled, sub, onPress, key) => (
    <PressableScale
      key={key}
      scaleTo={0.98}
      style={[styles.person, selected && styles.personOn, disabled && styles.personOff]}
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected, disabled }}
      accessibilityLabel={employee.name}
    >
      <Avatar name={employee.name} size={36} />
      <View style={styles.personBody}>
        <Text style={styles.personName} numberOfLines={1}>
          {employee.name}
        </Text>
        {sub ? (
          <Text style={styles.personSub} numberOfLines={1}>
            {sub}
          </Text>
        ) : null}
      </View>
      {disabled ? (
        <Feather name="lock" size={16} color={theme.gray400} />
      ) : (
        <View style={[styles.check, selected && styles.checkOn]}>
          {selected ? <Feather name="check" size={15} color={theme.onBrand} /> : null}
        </View>
      )}
    </PressableScale>
  )

  // Programado: persona del grupo del líder; si está ocupada, se cambia por alguien libre del proceso
  const programmedRow = (employee) => {
    if (!employee.busy_in) return person(employee, true, false, employee.borrowed_from ? `Refuerzo de ${employee.borrowed_from}` : employee.document, undefined, `own-${employee.id}`)
    const replacement = replacementOf(scanned, replacements, employee)
    return (
      <View key={`own-${employee.id}`} style={styles.list}>
        {person(employee, false, true, busyText(employee), undefined, `busy-${employee.id}`)}
        {replacement ? (
          person(replacement, true, false, `${replacement.workstation ?? ''} · en lugar de ${employee.name} (toca para quitar)`, () => onReplace(employee, null), `rep-${employee.id}`)
        ) : (
          <PressableScale scaleTo={0.98} style={styles.replaceBtn} disabled={busy} onPress={() => setReplacing(employee)} accessibilityRole="button">
            <Feather name="user-plus" size={18} color={theme.navyText} />
            <Text style={styles.replaceText} numberOfLines={1}>
              {`En lugar de ${employee.name}...`}
            </Text>
          </PressableScale>
        )}
      </View>
    )
  }

  const busyText = (employee) => `Ocupado${employee.busy_in ? ` en ${employee.busy_in}` : ''}`

  return (
    <View style={styles.card}>
      <CardHead
        icon="users"
        tint="purple"
        title="Grupo de trabajo"
        subtitle={programmed ? 'Grupo programado por el líder' : 'Toca a una persona para retirarla o sumarla'}
        aside={<StatusPill label={`${count} ${count === 1 ? 'persona' : 'personas'}`} tone={count ? 'info' : 'danger'} />}
      />

      {!own.length && !busyOnes.length ? (
        <Text style={styles.empty}>No hay empleados asociados a este puesto.</Text>
      ) : (
        <View style={styles.list}>
          {own.map((employee) =>
            programmed
              ? programmedRow(employee)
              : person(employee, !removed.includes(employee.id), false, employee.document, () => onToggle(employee, false), `own-${employee.id}`),
          )}
          {programmed ? null : busyOnes.map((employee) => person(employee, false, true, busyText(employee), undefined, `busy-${employee.id}`))}
        </View>
      )}

      {!programmed && borrowable.length ? (
        <>
          <Text style={styles.label}>REFUERZO DE OTROS PUESTOS</Text>
          {borrowable.length > 5 ? <SearchInput placeholder="Buscar persona de otro puesto..." delay={150} onSearch={setSearch} /> : null}
          <View style={styles.list}>
            {borrowable.filter((employee) => matchesWords(`${employee.name} ${employee.document ?? ''} ${employee.workstation ?? ''}`, search)).map((employee) =>
              person(
                employee,
                added.includes(employee.id),
                !!employee.busy,
                employee.busy ? busyText(employee) : [employee.document, employee.workstation].filter(Boolean).join(' · '),
                () => onToggle(employee, true),
                `borrow-${employee.id}`,
              ),
            )}
          </View>
        </>
      ) : null}
      <ActionSheet
        visible={!!replacing}
        onClose={() => setReplacing(null)}
        title={replacing ? `En lugar de ${replacing.name}` : ''}
        subtitle={(scanned?.replacements ?? []).length ? 'Personas libres del proceso' : 'No hay personas libres en este momento'}
        actions={(scanned?.replacements ?? [])
          .filter((option) => !chosen.some((item) => item.id === option.id))
          .map((option) => ({
            icon: 'user',
            label: `${option.name} · ${option.workstation ?? ''}`,
            onPress: () => onReplace(replacing, option.id),
          }))}
      />
    </View>
  )
}

export default EmployeePicker
