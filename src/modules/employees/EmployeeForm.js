import { useEffect, useState } from 'react'
import FormGate, { useGateTask } from '../../components/FormGate'
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useRouter } from 'expo-router'
import Feather from '@expo/vector-icons/Feather'
import { useConfirm } from '../../context/ConfirmContext'
import { useToast } from '../../context/ToastContext'
import { usePageAction } from '../../context/ChromeContext'
import api from '../../api/api'
import useOptions from '../../hooks/useOptions'
import EmployeesService from '../../services/employees.service'
import Avatar from '../../components/Avatar'
import Button from '../../components/Button'
import { DateField, FieldLabel, InputField, SelectField } from '../../components/forms'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius, NAV_SPACE } from '../../theme/layout'
import { personFullName } from '../people/PersonList'
import { fileUrl } from '../trademarks/fileUrl'
import Spinner from '../../components/Spinner'

/**
 * Crear y editar empleado (employees/Create.js y employees/Edit.js de la web). El área solo sirve para cargar los
 * cargos de esa área (no se envía). Al crear solo se ofrecen personas que aún no son empleados
 * (GET /people/all?with_employee=false); al editar la persona no se puede cambiar (como en la web) y solo se
 * muestra. La fecha de fin se habilita cuando hay fecha de inicio y el backend exige que sea posterior.
 * El puesto de trabajo (opcional) es un solo elemento del último nivel del flujo de producción: una operación, un
 * subproceso sin operaciones o un proceso sin subprocesos. Se envía como `workstation_id` (id del subitem; null lo
 * quita), igual que EmployeeStoreRequest y employees/Create.js de la web.
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingTop: 4, paddingBottom: 130 + NAV_SPACE, gap: 14 },
  card: { backgroundColor: t.surface, borderRadius: radius.card, padding: 16, ...cardShadow },
  cardTitle: { fontFamily: font.poppinsSemi, fontSize: 13, letterSpacing: 0.5, color: t.textMuted, marginBottom: 12, textTransform: 'uppercase' },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: t.surface, borderTopWidth: 1, borderTopColor: t.border, paddingHorizontal: 12, paddingTop: 12 },
  loading: { alignItems: 'center', paddingVertical: 48, gap: 12 },
  loadingText: { fontFamily: font.montserratBold, fontSize: 12, letterSpacing: 1.5, color: t.gray500 },
  person: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: t.tertiaryBg, borderRadius: 12, padding: 12, marginBottom: 16 },
  personName: { fontFamily: font.montserratSemi, fontSize: 14, color: t.textEmphasis },
  personDetail: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: 2 },
  hint: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: -8, marginBottom: 14 },
  disabled: { opacity: 0.5 },
})

const personLabel = (person) => `${person.document ?? ''} | ${person.names ?? ''} ${person.last_names ?? ''}`
const PEOPLE_NEW = { url: '/people/all', params: { with_employee: false }, listKey: 'people', label: personLabel }
const AREAS = { url: '/organizational_structure/areas/all', listKey: 'areas', label: 'name' }
const RISK_MANAGERS = { url: '/risk_managers/all', listKey: 'risk_managers', label: 'name' }
const HEALTH_ENTITIES = { url: '/health_entities/all', listKey: 'health_entities', label: 'name' }
const PENSION_FUNDS = { url: '/pension_funds/all', listKey: 'pension_funds', label: 'name' }
const COMPENSATION_FUNDS = { url: '/compensation_funds/all', listKey: 'compensation_funds', label: 'name' }

// Opciones del puesto de trabajo a partir de GET /workflow/processes/all. El valor es el id del subitem (procesos,
// subprocesos y operaciones comparten la tabla, así que no se repite); la lista las agrupa por proceso y subproceso,
// y en el campo queda la cadena completa (PROCESO → SUBPROCESO → OPERACIÓN)
const workstationOptions = (processes) =>
  processes.flatMap((process) => {
    const subprocesses = process.subprocesses ?? []
    if (!subprocesses.length) return [{ value: process.id, label: process.name }]
    return subprocesses.flatMap((subprocess) => {
      const operations = subprocess.operations ?? []
      if (!operations.length) return [{ value: subprocess.id, label: subprocess.name, groups: [process.name], summary: `${process.name} → ${subprocess.name}` }]
      return operations.map((operation) => ({
        value: operation.id,
        label: operation.name,
        groups: [process.name, subprocess.name],
        summary: `${process.name} → ${subprocess.name} → ${operation.name}`,
      }))
    })
  })

const EMPTY = {
  person_id: null,
  start_date: '',
  end_date: '',
  area_id: null,
  position_id: null,
  operation_center: '',
  risk_manager_id: null,
  health_entity_id: null,
  pension_fund_id: null,
  compensation_fund_id: null,
  workstation_id: null,
}

const EmployeeFormContent = ({ id }) => {
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const insets = useSafeAreaInsets()
  const editing = id !== undefined && id !== null
  const { options: people, loading: loadingPeople } = useOptions(editing ? null : PEOPLE_NEW)
  const { options: areas } = useOptions(AREAS)
  const { options: riskManagers } = useOptions(RISK_MANAGERS)
  const { options: healthEntities } = useOptions(HEALTH_ENTITIES)
  const { options: pensionFunds } = useOptions(PENSION_FUNDS)
  const { options: compensationFunds } = useOptions(COMPENSATION_FUNDS)
  const [values, setValues] = useState(EMPTY)
  const [workstations, setWorkstations] = useState([])
  const [person, setPerson] = useState(null) // persona del empleado que se edita (solo lectura)
  const [positions, setPositions] = useState({ forArea: null, items: [] })
  const [errors, setErrors] = useState({})
  const [loading, setLoading] = useState(editing)
  useGateTask(loading)
  const [saving, setSaving] = useState(false)

  usePageAction(`${editing ? 'Editar' : 'Crear'} Empleado`)

  useEffect(() => {
    if (!editing) return
    let active = true
    EmployeesService.find(id)
      .then((response) => {
        if (!active) return
        const employee = response.data?.employee ?? {}
        setPerson(employee.person ?? null)
        setValues({
          person_id: employee.person_id ?? employee.person?.id ?? null,
          start_date: employee.start_date ? String(employee.start_date).slice(0, 10) : '',
          end_date: employee.end_date ? String(employee.end_date).slice(0, 10) : '',
          area_id: employee.position?.area?.[0]?.id ?? null,
          position_id: employee.position_id ?? employee.position?.id ?? null,
          operation_center: employee.operation_center ?? '',
          risk_manager_id: employee.risk_manager_id ?? null,
          health_entity_id: employee.health_entity_id ?? null,
          pension_fund_id: employee.pension_fund_id ?? null,
          compensation_fund_id: employee.compensation_fund_id ?? null,
          workstation_id: employee.workstation_id ?? employee.workstation?.id ?? null,
        })
      })
      .catch((error) => {
        toast.error(error?.error?.message ?? 'No se pudo cargar el empleado')
        router.back()
      })
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  // Puestos de trabajo: los procesos con sus subprocesos y operaciones (como en la web)
  useEffect(() => {
    let active = true
    api
      .get('/workflow/processes/all')
      .then((response) => active && setWorkstations(workstationOptions(response.data?.data?.processes ?? [])))
      .catch(() => active && setWorkstations([]))
    return () => {
      active = false
    }
  }, [])

  // Los cargos dependen del área elegida (GET /organizational_structure/areas/positions/all/{area_id}). La lista
  // guarda para qué área se cargó, así una lista vieja nunca se muestra tras cambiar de área
  useEffect(() => {
    const areaId = values.area_id
    if (!areaId) return
    let active = true
    api
      .get(`/organizational_structure/areas/positions/all/${areaId}`)
      .then((response) => {
        if (!active) return
        const items = (response.data?.data?.positions ?? []).map((item) => ({ label: item.name, value: item.id }))
        setPositions({ forArea: areaId, items })
      })
      .catch(() => active && setPositions({ forArea: areaId, items: [] }))
    return () => {
      active = false
    }
  }, [values.area_id])
  const positionOptions = values.area_id && positions.forArea === values.area_id ? positions.items : []

  const set = (key, value) => {
    setValues((current) => ({ ...current, [key]: value }))
    setErrors((current) => ({ ...current, [key]: undefined }))
  }

  // Al cambiar el área se limpia el cargo, porque pertenece a la lista anterior
  const changeArea = (next) => {
    setValues((current) => ({ ...current, area_id: next, position_id: null }))
    setErrors((current) => ({ ...current, position_id: undefined }))
  }

  const save = async () => {
    const ok = await confirm({
      icon: 'question',
      title: `${editing ? 'Editar' : 'Crear'} Empleado`,
      message: `Se ${editing ? 'actualizará' : 'guardará'} la información del empleado en el sistema.`,
      question: '¿Deseas continuar?',
      confirmText: editing ? 'Sí, actualizar' : 'Sí, crear',
      cancelText: 'Cancelar',
    })
    if (!ok) {
      toast.error('Acción cancelada')
      return
    }
    setSaving(true)
    try {
      // area_id es solo de la interfaz; el centro de operación y la fecha de fin son opcionales (null si están vacíos)
      const { area_id: _area, ...rest } = values
      const payload = {
        ...rest,
        operation_center: rest.operation_center.trim() || null,
        end_date: rest.end_date || null,
        workstation_id: rest.workstation_id ? Number(rest.workstation_id) : null,
      }
      const response = await (editing ? EmployeesService.update(id, payload) : EmployeesService.store(payload))
      toast.success(response.message ?? 'Guardado')
      router.back()
    } catch (error) {
      if (error.errors) {
        setErrors(error.errors)
        toast.error(error.message ?? 'Error de validación.')
      } else {
        toast.error(error?.error?.message ?? 'No se pudo guardar')
      }
      setSaving(false)
    }
  }

  const endDisabled = !values.start_date

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {loading ? (
          <View style={styles.loading}>
            <Spinner screen>
              <Text style={styles.loadingText}>CARGANDO DATOS...</Text>
            </Spinner>
          </View>
        ) : (
          <>
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Persona</Text>
              {editing ? (
                <View>
                  <FieldLabel icon="user" label="Persona" />
                  <View style={styles.person}>
                    <Avatar uri={fileUrl(person?.photo?.path)} name={person?.names} size={40} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.personName}>{personFullName(person) || '—'}</Text>
                      <Text style={styles.personDetail}>Doc. {person?.document ?? 'N/A'}</Text>
                    </View>
                    <Feather name="lock" size={16} color={theme.gray400} />
                  </View>
                  {Array.isArray(errors.person_id) ? <Text style={[styles.hint, { color: theme.danger }]}>{errors.person_id.join('\n')}</Text> : null}
                </View>
              ) : (
                <>
                  <SelectField
                    icon="user"
                    label="Persona"
                    required
                    options={people}
                    value={values.person_id}
                    onChange={(next) => set('person_id', next)}
                    errors={errors.person_id}
                    placeholder={loadingPeople ? 'Cargando personas...' : 'Seleccione una persona'}
                  />
                  <Text style={styles.hint}>Solo aparecen las personas que aún no son empleados.</Text>
                </>
              )}
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>Contrato</Text>
              <DateField label="Fecha Inicio de Contrato" required value={values.start_date} onChange={(next) => set('start_date', next)} errors={errors.start_date} />
              <View pointerEvents={endDisabled ? 'none' : 'auto'} style={endDisabled && styles.disabled}>
                <DateField label="Fecha Fin de Contrato" value={values.end_date} onChange={(next) => set('end_date', next)} errors={errors.end_date} />
              </View>
              <Text style={styles.hint}>{endDisabled ? 'Primero elige la fecha de inicio.' : 'Opcional; debe ser posterior a la fecha de inicio.'}</Text>
              <SelectField icon="map-pin" label="Área" required options={areas} value={values.area_id} onChange={changeArea} errors={errors.area_id} placeholder="Seleccione un área" />
              <SelectField
                icon="briefcase"
                label="Cargo"
                required
                options={positionOptions}
                value={values.position_id}
                onChange={(next) => set('position_id', next)}
                errors={errors.position_id}
                placeholder={values.area_id ? 'Seleccione un cargo' : 'Primero elige el área'}
              />
              <SelectField
                icon="git-branch"
                label="Puesto de Trabajo"
                clearable
                options={workstations}
                value={values.workstation_id}
                onChange={(next) => set('workstation_id', next)}
                errors={errors.workstation_id}
                placeholder="Seleccione el puesto (opcional)"
              />
              <InputField
                icon="home"
                label="Centro de Operación"
                value={values.operation_center}
                onChangeText={(text) => set('operation_center', text)}
                errors={errors.operation_center}
                autoCapitalize="characters"
                placeholder="Opcional"
              />
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>Seguridad social</Text>
              <SelectField
                icon="shield"
                label="Administradora de Riesgos"
                required
                options={riskManagers}
                value={values.risk_manager_id}
                onChange={(next) => set('risk_manager_id', next)}
                errors={errors.risk_manager_id}
                placeholder="Seleccione una administradora"
              />
              <SelectField
                icon="heart"
                label="Entidad de Salud"
                required
                options={healthEntities}
                value={values.health_entity_id}
                onChange={(next) => set('health_entity_id', next)}
                errors={errors.health_entity_id}
                placeholder="Seleccione una entidad"
              />
              <SelectField
                icon="database"
                label="Fondo de Pensión"
                required
                options={pensionFunds}
                value={values.pension_fund_id}
                onChange={(next) => set('pension_fund_id', next)}
                errors={errors.pension_fund_id}
                placeholder="Seleccione un fondo de pensión"
              />
              <SelectField
                icon="briefcase"
                label="Caja de Compensación"
                required
                options={compensationFunds}
                value={values.compensation_fund_id}
                onChange={(next) => set('compensation_fund_id', next)}
                errors={errors.compensation_fund_id}
                placeholder="Seleccione una caja de compensación"
              />
            </View>
          </>
        )}
      </ScrollView>
      {loading ? null : (
        <View style={[styles.footer, { paddingBottom: insets.bottom + NAV_SPACE + 12 }]}>
          <Button variant="save" icon="save" title="Guardar" loading={saving} onPress={save} />
        </View>
      )}
    </KeyboardAvoidingView>
  )
}

const EmployeeForm = (props) => (
  <FormGate>
    <EmployeeFormContent {...props} />
  </FormGate>
)

export default EmployeeForm
