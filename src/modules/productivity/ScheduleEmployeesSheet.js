import { useState } from 'react'
import { Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { radius, navInsetOf } from '../../theme/layout'
import Avatar from '../../components/Avatar'
import Button from '../../components/Button'
import PressableScale from '../../components/PressableScale'
import StatusPill from '../../components/StatusPill'

const makeStyles = (t) => ({
  backdrop: { flex: 1, backgroundColor: t.overlay, justifyContent: 'flex-end' },
  sheet: { backgroundColor: t.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingTop: 12, maxHeight: '90%' },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: t.gray300, marginBottom: 8 },
  head: { paddingHorizontal: 20, gap: 4, marginBottom: 12 },
  title: { fontFamily: font.montserratBold, fontSize: 18, color: t.textEmphasis },
  body: { paddingHorizontal: 20, paddingBottom: 12, gap: 14 },
  summary: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, backgroundColor: t.surfaceAlt, borderRadius: radius.card, padding: 14 },
  summaryItem: { minWidth: '40%', flexGrow: 1, gap: 2 },
  summaryLabel: { fontFamily: font.poppinsSemi, fontSize: 10, letterSpacing: 0.8, color: t.textMuted },
  summaryValue: { fontFamily: font.interSemi, fontSize: 14, color: t.textEmphasis },
  section: { fontFamily: font.poppinsSemi, fontSize: 11, letterSpacing: 0.8, color: t.textMuted, marginTop: 4 },
  empty: { fontFamily: font.inter, fontSize: 13, color: t.danger, lineHeight: 19 },
  muted: { fontFamily: font.inter, fontSize: 13, color: t.textMuted, lineHeight: 19 },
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
  personBorrowed: { borderColor: t.tints.purple.fg, backgroundColor: t.tints.purple.bg },
  personOff: { opacity: 0.55 },
  personBody: { flex: 1, gap: 1 },
  personName: { fontFamily: font.interSemi, fontSize: 14, color: t.text },
  personStruck: { textDecorationLine: 'line-through', color: t.textMuted },
  personSub: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  personBusy: { fontFamily: font.inter, fontSize: 12, color: t.danger },
  personConflict: { borderColor: t.danger, backgroundColor: t.dangerSoft },
  notice: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, backgroundColor: t.dangerSoft, borderRadius: radius.sm, padding: 10 },
  noticeBody: { flex: 1, gap: 2 },
  noticeTitle: { fontFamily: font.interSemi, fontSize: 13, color: t.dangerDark },
  noticeText: { fontFamily: font.inter, fontSize: 12, color: t.dangerDark, lineHeight: 17 },
  search: {
    minHeight: 48,
    borderRadius: radius.input,
    borderWidth: 1.5,
    borderColor: t.border,
    backgroundColor: t.surfaceAlt,
    paddingHorizontal: 14,
    fontFamily: font.inter,
    fontSize: 14,
    color: t.text,
  },
  module: { fontFamily: font.montserratBold, fontSize: 13, color: t.textEmphasis, marginTop: 4 },
  footer: { flexDirection: 'row', gap: 12, paddingHorizontal: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: t.border },
})

/**
 * "Gestionar empleados" de una fila de la programación (EmployeesModal de Schedule.js de la web), como hoja desde
 * abajo: arriba el puesto, la referencia, el horario y cuántos trabajan; luego el grupo de trabajo (los del puesto y
 * los prestados, con el puesto de origen) y, abajo, el buscador de personas de otros puestos del proceso para sumarlas
 * de refuerzo (se guardan con `borrowed_from`). Los ocupados en ese horario no se pueden sumar.
 *
 * @param {Object|null} staffing - { key, employees } de la fila que se edita (null = cerrada)
 * @param {Object|null} context - { module, reference, range, own, others, modules }
 * @param {boolean} [picking] - Programación en cadena: el grupo se arma desde cero (botón «Seleccionar todos los
 *   disponibles» y sección «Disponibles del puesto»), con `staffing.notice` ({ title, text }) y `staffing.conflicts`
 *   ({ [employeeId]: mensaje }) que llegan de la revisión del servidor
 * @param {boolean} [applying] - Se está revisando el cambio: bloquea los botones
 */
const ScheduleEmployeesSheet = ({ staffing, context, onToggle, onBorrow, onClose, onApply, picking = false, applying = false }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const insets = useSafeAreaInsets()
  const [query, setQuery] = useState('')
  const selected = staffing?.employees ?? []
  const own = context?.own ?? []
  const borrowed = selected.map((id) => context?.others.find((employee) => employee.id === id)).filter(Boolean)
  const available = own.filter((employee) => !employee.busy)
  const allAvailable = available.length > 0 && available.every((employee) => selected.includes(employee.id))
  const toggleAvailable = () => available.filter((employee) => selected.includes(employee.id) === allAvailable).forEach((employee) => onToggle(employee.id))
  const text = query.trim().toLowerCase()
  const modules = (context?.modules ?? [])
    .map((module) => ({
      ...module,
      employees: module.employees.filter(
        (employee) =>
          !selected.includes(employee.id) &&
          (!text || text.split(' ').every((word) => `${employee.name} ${employee.document ?? ''} ${module.name}`.toLowerCase().includes(word))),
      ),
    }))
    .filter((module) => module.employees.length)

  const close = () => {
    setQuery('')
    onClose()
  }
  const apply = () => {
    setQuery('')
    onApply()
  }

  // Persona del grupo: tocar la retira o la devuelve (si está ocupada y no está en el grupo, no se puede devolver)
  const member = (employee, from = null) => {
    const active = selected.includes(employee.id)
    const blocked = !active && !!employee.busy
    const origin = from ?? context?.module
    const conflict = active ? staffing?.conflicts?.[employee.id] : null
    const reason = conflict ?? (!active ? employee.busy : null)
    return (
      <PressableScale
        key={employee.id}
        scaleTo={0.98}
        style={[styles.person, active && (from ? styles.personBorrowed : styles.personOn), blocked && styles.personOff, conflict && styles.personConflict]}
        onPress={() => onToggle(employee.id)}
        disabled={blocked || applying}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: active, disabled: blocked }}
        accessibilityLabel={employee.name}
      >
        <Avatar name={employee.name} size={36} />
        <View style={styles.personBody}>
          <Text style={[styles.personName, !active && styles.personStruck]} numberOfLines={1}>
            {employee.name}
          </Text>
          <Text style={styles.personSub} numberOfLines={1}>
            {[employee.document, active && origin ? String(origin).toUpperCase() : null].filter(Boolean).join(' · ') || ' '}
          </Text>
          {reason ? <Text style={styles.personBusy}>{reason}</Text> : null}
        </View>
        {blocked ? null : <Feather name={active ? 'x' : 'rotate-ccw'} size={18} color={theme.textMuted} />}
      </PressableScale>
    )
  }

  return (
    <Modal visible={!!staffing} transparent animationType="slide" onRequestClose={close}>
      <Pressable style={styles.backdrop} onPress={close}>
        <Pressable style={[styles.sheet, { paddingBottom: navInsetOf(insets) + 12 }]} onPress={() => {}}>
          <View style={styles.handle} />
          <View style={styles.head}>
            <Text style={styles.title}>Gestionar empleados</Text>
          </View>

          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            <View style={styles.summary}>
              <View style={styles.summaryItem}>
                <Text style={styles.summaryLabel}>PUESTO DE TRABAJO</Text>
                <Text style={styles.summaryValue}>{context?.module ?? '—'}</Text>
              </View>
              <View style={styles.summaryItem}>
                <Text style={styles.summaryLabel}>REFERENCIA</Text>
                <Text style={styles.summaryValue}>{context?.reference ?? 'Sin elegir'}</Text>
              </View>
              {context?.range ? (
                <View style={styles.summaryItem}>
                  <Text style={styles.summaryLabel}>HORARIO</Text>
                  <Text style={styles.summaryValue}>{context.range}</Text>
                </View>
              ) : null}
              <View style={styles.summaryItem}>
                <Text style={styles.summaryLabel}>TRABAJAN</Text>
                <StatusPill label={`${selected.length} ${selected.length === 1 ? 'persona' : 'personas'}`} tone={selected.length ? 'info' : 'danger'} size="md" />
              </View>
            </View>

            {staffing?.notice ? (
              <View style={styles.notice}>
                <Feather name="alert-circle" size={16} color={theme.dangerDark} style={{ marginTop: 1 }} />
                <View style={styles.noticeBody}>
                  <Text style={styles.noticeTitle}>{staffing.notice.title}</Text>
                  {staffing.notice.text ? <Text style={styles.noticeText}>{staffing.notice.text}</Text> : null}
                </View>
              </View>
            ) : null}

            <Text style={styles.section}>GRUPO DE TRABAJO</Text>
            {picking && available.length > 0 ? (
              <Button
                title={allAvailable ? `Quitar todos los disponibles (${available.length})` : `Seleccionar todos los disponibles (${available.length})`}
                icon="users"
                variant="add"
                size="sm"
                disabled={applying}
                onPress={toggleAvailable}
              />
            ) : null}
            {own.some((employee) => selected.includes(employee.id)) || borrowed.length ? (
              <View style={styles.list}>
                {own.filter((employee) => selected.includes(employee.id)).map((employee) => member(employee))}
                {borrowed.map((employee) => member(employee, employee.module))}
              </View>
            ) : (
              <Text style={styles.empty}>{own.length ? 'No hay personas para trabajar.' : 'El puesto no tiene empleados asociados.'}</Text>
            )}
            {own.some((employee) => !selected.includes(employee.id)) ? (
              <>
                <Text style={styles.section}>{picking ? 'DISPONIBLES DEL PUESTO' : 'RETIRADOS DEL GRUPO'}</Text>
                <View style={styles.list}>{own.filter((employee) => !selected.includes(employee.id)).map((employee) => member(employee))}</View>
              </>
            ) : null}

            <Text style={styles.section}>SUMAR DE OTRO PUESTO</Text>
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Buscar persona de otro puesto..."
              placeholderTextColor={theme.gray400}
              style={styles.search}
              accessibilityLabel="Buscar persona de otro puesto"
            />
            {modules.length ? (
              modules.map((module) => (
                <View key={module.name} style={styles.list}>
                  <Text style={styles.module}>{module.name}</Text>
                  {module.employees.map((employee) => (
                    <PressableScale
                      key={employee.id}
                      scaleTo={0.98}
                      style={[styles.person, !!employee.busy && styles.personOff]}
                      onPress={() => onBorrow(employee.id)}
                      disabled={!!employee.busy}
                      accessibilityRole="button"
                      accessibilityLabel={`Sumar a ${employee.name}`}
                    >
                      <Avatar name={employee.name} size={36} />
                      <View style={styles.personBody}>
                        <Text style={styles.personName} numberOfLines={1}>
                          {employee.name}
                        </Text>
                        {employee.document ? <Text style={styles.personSub}>{employee.document}</Text> : null}
                        {employee.busy ? <Text style={styles.personBusy}>{employee.busy}</Text> : null}
                      </View>
                      <Feather name={employee.busy ? 'lock' : 'user-plus'} size={18} color={employee.busy ? theme.gray400 : theme.blue} />
                    </PressableScale>
                  ))}
                </View>
              ))
            ) : (
              <Text style={styles.muted}>{text ? 'Nadie coincide con la búsqueda.' : 'No hay más personas en este proceso.'}</Text>
            )}
          </ScrollView>

          <View style={styles.footer}>
            <Button title="Cancelar" variant="light" disabled={applying} onPress={close} style={{ flex: 1 }} />
            <Button title={applying ? 'Revisando...' : 'Aplicar'} icon="users" variant="success" loading={applying} disabled={applying} onPress={apply} style={{ flex: 1 }} />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  )
}

export default ScheduleEmployeesSheet
