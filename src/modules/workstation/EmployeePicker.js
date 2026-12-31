import { useState } from 'react'
import { Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { radius } from '../../theme/layout'
import Avatar from '../../components/Avatar'
import PressableScale from '../../components/PressableScale'
import StatusPill from '../../components/StatusPill'
import CollapsibleCard from './CollapsibleCard'
import SearchResults from './SearchResults'
import { busyMembers, pendingReplacements, replacementOf } from './workstationModel'

const makeStyles = (t) => ({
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

const personText = (employee) => `${employee.name} ${employee.workstation ?? ''}`

const CountPill = ({ count }) => <StatusPill label={`${count} ${count === 1 ? 'persona' : 'personas'}`} tone={count ? 'info' : 'danger'} />

/**
 * Grupo de trabajo para iniciar (bloque GRUPO DE TRABAJO de la web): los empleados del puesto van marcados y se pueden
 * retirar con un toque; los ocupados en otro trabajo no se pueden elegir; los de otros puestos del mismo proceso
 * (`borrowable`) se buscan por nombre o puesto y se agregan de refuerzo. El backend valida la capacidad de la regla
 * según cuántos son. Va en acordeón: cerrado, salvo que falte decidir algo del grupo (`attention`, un ocupado por
 * reemplazar o nadie para trabajar).
 */
const EmployeePicker = ({ scanned, removed, added, onToggle, replacements = {}, onReplace, busy, attention = false }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const own = scanned?.employees ?? []
  const busyOnes = scanned?.busy_employees ?? []
  const borrowable = scanned?.borrowable ?? []
  const programmed = !!scanned?.programmed
  // Programado: ocupado (id) al que se le está buscando reemplazo; los libres ya elegidos no se repiten
  const [replacing, setReplacing] = useState(null)
  const busyGroup = busyMembers(scanned)
  const chosen = busyGroup.map((employee) => replacementOf(scanned, replacements, employee)).filter(Boolean)
  const count = programmed
    ? own.length - busyGroup.length + chosen.length
    : own.filter((employee) => !removed.includes(employee.id)).length + added.length

  const reinforcements = borrowable.filter((employee) => added.includes(employee.id))
  const free = (scanned?.replacements ?? []).filter((option) => !chosen.some((item) => item.id === option.id))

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
    if (!employee.busy_in) return person(employee, true, false, employee.borrowed_from ? `Refuerzo de ${employee.borrowed_from}` : null, undefined, `own-${employee.id}`)
    const replacement = replacementOf(scanned, replacements, employee)
    return (
      <View key={`own-${employee.id}`} style={styles.list}>
        {person(employee, false, true, busyText(employee), undefined, `busy-${employee.id}`)}
        {replacement ? (
          person(replacement, true, false, `${replacement.workstation ?? ''} · en lugar de ${employee.name} (toca para quitar)`, () => onReplace(employee, null), `rep-${employee.id}`)
        ) : (
          <>
            <PressableScale
              scaleTo={0.98}
              style={styles.replaceBtn}
              disabled={busy}
              onPress={() => setReplacing((current) => (current === employee.id ? null : employee.id))}
              accessibilityRole="button"
              accessibilityState={{ expanded: replacing === employee.id }}
            >
              <Feather name="user-plus" size={18} color={theme.navyText} />
              <Text style={styles.replaceText} numberOfLines={1}>
                {`En lugar de ${employee.name}...`}
              </Text>
            </PressableScale>
            {replacing !== employee.id ? null : free.length ? (
              <SearchResults
                items={free}
                textOf={personText}
                min={3}
                placeholder="Buscar persona libre..."
                empty="Ninguna persona libre coincide con la búsqueda."
                render={(option) =>
                  person(
                    option,
                    false,
                    false,
                    option.workstation,
                    () => {
                      setReplacing(null)
                      onReplace(employee, option.id)
                    },
                    `free-${option.id}`,
                  )
                }
              />
            ) : (
              <Text style={styles.empty}>No hay personas libres en este momento.</Text>
            )}
          </>
        )}
      </View>
    )
  }

  const busyText = (employee) => `Ocupado${employee.busy_in ? ` en ${employee.busy_in}` : ''}`

  return (
    <CollapsibleCard
      icon="users"
      tint="purple"
      title="Grupo de trabajo"
      subtitle={programmed ? 'Grupo programado por el líder' : 'Toca a una persona para retirarla o sumarla'}
      aside={<CountPill count={count} />}
      startOpen={attention || !count || pendingReplacements(scanned, replacements).length > 0}
    >
      {!own.length && !busyOnes.length ? (
        <Text style={styles.empty}>No hay empleados asociados a este puesto.</Text>
      ) : (
        <View style={styles.list}>
          {own.map((employee) =>
            programmed
              ? programmedRow(employee)
              : person(employee, !removed.includes(employee.id), false, null, () => onToggle(employee, false), `own-${employee.id}`),
          )}
          {programmed ? null : busyOnes.map((employee) => person(employee, false, true, busyText(employee), undefined, `busy-${employee.id}`))}
        </View>
      )}

      {!programmed && borrowable.length ? (
        <>
          <Text style={styles.label}>REFUERZO DE OTROS PUESTOS</Text>
          {reinforcements.length ? (
            <View style={styles.list}>
              {reinforcements.map((employee) => person(employee, true, false, employee.workstation, () => onToggle(employee, true), `added-${employee.id}`))}
            </View>
          ) : null}
          <SearchResults
            items={borrowable.filter((employee) => !added.includes(employee.id))}
            textOf={personText}
            min={3}
            placeholder="Buscar persona de otro puesto..."
            empty="Ninguna persona de otro puesto coincide con la búsqueda."
            render={(employee) =>
              person(
                employee,
                false,
                !!employee.busy,
                employee.busy ? busyText(employee) : employee.workstation,
                () => onToggle(employee, true),
                `borrow-${employee.id}`,
              )
            }
          />
        </>
      ) : null}
    </CollapsibleCard>
  )
}

/** Grupo de trabajo del trabajo en curso (acordeón cerrado): quiénes trabajan y de qué puesto son. */
export const TeamCard = ({ employees, stationName }) => {
  const styles = useStyles(makeStyles)
  if (!employees?.length) return null
  return (
    <CollapsibleCard icon="users" tint="purple" title="Grupo de trabajo" aside={<CountPill count={employees.length} />}>
      <View style={styles.list}>
        {employees.map((employee) => (
          <View key={employee.id} style={styles.person}>
            <Avatar name={employee.name} size={36} />
            <View style={styles.personBody}>
              <Text style={styles.personName} numberOfLines={1}>
                {employee.name}
              </Text>
              <Text style={styles.personSub} numberOfLines={1}>
                {employee.borrowed_from ? `Refuerzo de ${employee.borrowed_from}` : (stationName ?? '')}
              </Text>
            </View>
          </View>
        ))}
      </View>
    </CollapsibleCard>
  )
}

export default EmployeePicker
