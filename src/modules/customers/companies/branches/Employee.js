import { useEffect, useState } from 'react'
import { ScrollView, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useAuth } from '../../../../context/AuthContext'
import { useConfirm } from '../../../../context/ConfirmContext'
import { useToast } from '../../../../context/ToastContext'
import { usePageAction } from '../../../../context/ChromeContext'
import Button from '../../../../components/Button'
import ListRow from '../../../../components/ListRow'
import PageCard from '../../../../components/PageCard'
import ParentLabel from '../../../../components/ParentLabel'
import SearchSelectField from '../../../../components/SearchSelectField'
import Spinner from '../../../../components/Spinner'
import BranchesService from '../../../../services/branches.service'
import EmployeesService from '../../../../services/employees.service'
import { useStyles } from '../../../../theme/ThemeContext'
import { font } from '../../../../theme/fonts'
import { NAV_SPACE, navInsetOf } from '../../../../theme/layout'
import { errorReason } from '../../../../utils/errorReason'
import { EMPLOYEE_LISTS, canAny } from '../../../../utils/listPermissions'
import { personName } from '../../../../utils/personName'

/**
 * Impulsadora a cargo de una sucursal (branches/Employee.js de la web): un solo empleado, y solo si la sucursal tiene
 * impulso o exhibición. El backend exige que la sucursal esté en las zonas del empleado.
 *
 * @param {string|number} id - Sucursal
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingTop: 4 },
  center: { alignItems: 'center', paddingVertical: 48 },
  centerText: { fontFamily: font.montserratBold, fontSize: 11, letterSpacing: 1.5, color: t.gray500 },
  text: { fontFamily: font.inter, fontSize: 13, lineHeight: 19, color: t.textMuted },
  hint: { fontFamily: font.inter, fontSize: 12, lineHeight: 17, color: t.textMuted, marginTop: -8, marginBottom: 14 },
})

const toOption = (employee) => {
  const zones = [...(employee.zones ?? []), ...(employee.subzones ?? [])].map((zone) => zone.name)
  const position = employee.position?.name ? ` (${employee.position.name})` : ''
  return { value: employee.id, name: personName(employee.person), label: `${personName(employee.person)}${position} · ${zones.join(', ') || 'Sin zonas'}` }
}

const BranchEmployee = ({ id }) => {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const toast = useToast()
  const confirm = useConfirm()
  const styles = useStyles(makeStyles)
  const { can } = useAuth()
  const [branch, setBranch] = useState(null)
  const [found, setFound] = useState(null)
  const [options, setOptions] = useState([])
  const [employeeId, setEmployeeId] = useState(null)
  const [errors, setErrors] = useState([])
  const [saving, setSaving] = useState(false)

  const canList = canAny(can, EMPLOYEE_LISTS)
  const canFind = can('employees.find')
  const canAssign = can('branches.employee.assign')
  const canRemove = can('branches.employee.remove')
  const current = branch?.employee
  const currentId = current?.id
  const currentName = (found?.id === currentId && personName(found?.person)) || `Empleado #${currentId}`

  usePageAction('Impulsadora')

  useEffect(() => {
    let active = true
    BranchesService.find(id)
      .then((response) => active && setBranch(response.data?.branch ?? {}))
      .catch((error) => {
        if (!active) return
        toast.error(errorReason(error, 'No se pudo cargar la sucursal'))
        router.back()
      })
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  // La sucursal trae al empleado sin su persona: el nombre se consulta aparte, si hay permiso
  useEffect(() => {
    if (!currentId || !canFind) return
    let active = true
    EmployeesService.find(currentId)
      .then((response) => active && setFound(response.data?.employee ?? null))
      .catch(() => {})
    return () => {
      active = false
    }
  }, [currentId, canFind])

  const search = async (text) => {
    const response = await EmployeesService.all({ search: text, per_page: 20, page: 1, with_trashed: false })
    const next = (response.data?.employees ?? []).map(toOption)
    setOptions(next)
    return next
  }

  const run = async (action, success) => {
    setSaving(true)
    try {
      const response = await action()
      setBranch(response.data?.branch ?? branch)
      setEmployeeId(null)
      setErrors([])
      toast.success(success)
    } catch (error) {
      setErrors(error?.errors?.employee_id ?? [])
      toast.error(errorReason(error))
    } finally {
      setSaving(false)
    }
  }

  const assign = async () => {
    if (saving) return
    const name = options.find((option) => option.value === employeeId)?.name || `Empleado #${employeeId}`
    const ok = await confirm({
      icon: 'question',
      title: 'Asignar Impulsadora',
      message: current ? `Reemplazará a ${currentName} en ${branch.name}:` : `Quedará a cargo de ${branch.name}:`,
      emphasis: name,
      question: '¿Deseas continuar?',
      confirmText: 'Sí, asignar',
      cancelText: 'Cancelar',
    })
    if (ok) await run(() => BranchesService.assignEmployee(id, employeeId), 'Impulsadora asignada con éxito')
  }

  const remove = async () => {
    if (saving) return
    const ok = await confirm({
      icon: 'warning',
      title: 'Quitar Impulsadora',
      message: `Dejará de estar a cargo de ${branch.name}:`,
      emphasis: currentName,
      question: '¿Deseas continuar?',
      confirmText: 'Sí, quitar',
      cancelText: 'No, cancelar',
      danger: true,
    })
    if (ok) await run(() => BranchesService.removeEmployee(id), 'Impulsadora quitada con éxito')
  }

  if (!branch) {
    return (
      <View style={styles.center}>
        <Spinner screen>
          <Text style={styles.centerText}>CARGANDO DATOS...</Text>
        </Spinner>
      </View>
    )
  }

  const allowed = branch.has_impulse || branch.has_display

  return (
    <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: 24 + NAV_SPACE + navInsetOf(insets) }]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <ParentLabel label={`Sucursal: ${branch.code} - ${branch.name}`} style={{ marginBottom: 14 }} />

      <PageCard title="A cargo">
        {current ? (
          <>
            <ListRow card={false} first icon="user" title={currentName} subtitle={canFind ? undefined : 'Necesitas el permiso de consultar empleados para ver el nombre.'} />
            {canRemove ? <Button variant="outline-danger" size="sm" icon="trash-2" title="Quitar" onPress={remove} disabled={saving} style={{ marginTop: 8 }} /> : null}
          </>
        ) : (
          <Text style={styles.text}>Sin nadie a cargo.</Text>
        )}
      </PageCard>

      {canAssign ? (
        <PageCard title={current ? 'Reemplazar' : 'Asignar'}>
          {allowed ? (
            <>
              <SearchSelectField
                icon="user"
                label="Empleado"
                required
                value={employeeId}
                search={search}
                onChange={(next) => {
                  setEmployeeId(next)
                  setErrors([])
                }}
                errors={errors}
                placeholder="Seleccione un empleado"
                disabled={!canList || saving}
              />
              <Text style={styles.hint}>
                {canList ? 'La sucursal debe estar en las zonas del empleado. Solo puede haber una persona a cargo.' : 'Necesitas el permiso de listar empleados para elegirlo.'}
              </Text>
              <Button icon="user-check" title="Asignar" onPress={assign} loading={saving} disabled={!employeeId || employeeId === currentId} />
            </>
          ) : (
            <Text style={styles.text}>Esta sucursal no tiene impulso ni exhibición: activa alguno al editarla para poder asignar a alguien.</Text>
          )}
        </PageCard>
      ) : null}
    </ScrollView>
  )
}

export default BranchEmployee
