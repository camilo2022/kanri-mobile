import { useEffect, useRef, useState } from 'react'
import { ScrollView, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Button from '../../components/Button'
import ListRow from '../../components/ListRow'
import PageCard from '../../components/PageCard'
import ParentLabel from '../../components/ParentLabel'
import SearchSelectField from '../../components/SearchSelectField'
import Spinner from '../../components/Spinner'
import { FieldHint } from '../../components/crud/RecordForm'
import { useAuth } from '../../context/AuthContext'
import { usePageAction } from '../../context/ChromeContext'
import { useConfirm } from '../../context/ConfirmContext'
import { useToast } from '../../context/ToastContext'
import BranchesService from '../../services/branches.service'
import { useStyles } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { NAV_SPACE, navInsetOf } from '../../theme/layout'
import { errorReason } from '../../utils/errorReason'
import { findEmployee } from './employee'

/**
 * Sucursales a cargo de un empleado (employees/Branches.js de la web). Cada sucursal con impulso o exhibición tiene
 * una sola persona a cargo, y debe estar en las zonas de esa persona.
 *
 * @param {string|number} id - Empleado
 */
const PAGE = 200
const ENOUGH = 20

const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingTop: 4 },
  center: { alignItems: 'center', paddingVertical: 48 },
  centerText: { fontFamily: font.montserratBold, fontSize: 11, letterSpacing: 1.5, color: t.gray500 },
  text: { fontFamily: font.inter, fontSize: 13, lineHeight: 19, color: t.textMuted },
})

const labelOf = (branch) => [branch.code, branch.name].filter(Boolean).join(' - ')
const serviceOf = (branch) => [branch.has_impulse && 'Impulso', branch.has_display && 'Exhibición'].filter(Boolean).join(' y ') || 'Sin impulso ni exhibición'

// La misma regla del backend (BranchZoningService): una ciudad con subzona pide esa subzona; con zona y sin subzona, la zona
const isInZones = (branch, { zones = [], subzones = [] }) => {
  if (!zones.length) return false
  if (branch.location_type !== 'city') return true
  const { zone, subzone } = branch.location ?? {}
  return subzone ? subzones.some((item) => item.id === subzone.id) : zones.some((item) => item.id === zone?.id)
}

const EmployeeBranches = ({ id }) => {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const toast = useToast()
  const confirm = useConfirm()
  const styles = useStyles(makeStyles)
  const { can } = useAuth()
  const [employee, setEmployee] = useState(null)
  const [branchId, setBranchId] = useState(null)
  const [errors, setErrors] = useState([])
  const [saving, setSaving] = useState(false)
  const found = useRef(new Map())

  const canList = can('branches.all')
  const canFind = can('branches.find')
  const canAssign = can('branches.employee.assign')
  const canRemove = can('branches.employee.remove')

  usePageAction('Sucursales a cargo')

  useEffect(() => {
    let active = true
    findEmployee(id)
      .then((response) => active && setEmployee(response.data?.employee ?? {}))
      .catch((error) => {
        if (!active) return
        toast.error(errorReason(error, 'No se pudo cargar el empleado'))
        router.back()
      })
    return () => {
      active = false
    }
    // La pantalla carga una vez, al abrirse
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!employee) {
    return (
      <View style={styles.center}>
        <Spinner screen>
          <Text style={styles.centerText}>CARGANDO DATOS...</Text>
        </Spinner>
      </View>
    )
  }

  const branches = employee.branches ?? []
  const hasZones = !!employee.zones?.length

  // El listado no filtra por impulso ni por las zonas de otra persona: se recorre hasta juntar suficientes que sirvan
  const search = async (text) => {
    const options = []
    let pages = 1
    for (let page = 1; page <= pages && options.length < ENOUGH; page++) {
      const response = await BranchesService.all({ search: text, per_page: PAGE, page, with_trashed: false, column: 'name', dir: 'asc' })
      pages = response.data?.meta?.pagination?.total_pages ?? 1
      for (const branch of response.data?.branches ?? []) {
        if (!(branch.has_impulse || branch.has_display) || !isInZones(branch, employee) || branches.some((item) => item.id === branch.id)) continue
        found.current.set(branch.id, branch)
        options.push({ value: branch.id, label: [labelOf(branch), branch.company?.name, branch.location?.name, serviceOf(branch)].filter(Boolean).join(' · ') })
      }
    }
    return options
  }

  // Quién tiene la sucursal ahora mismo; undefined: no se pudo saber
  const currentOf = async (target) => {
    if (!canFind) return undefined
    try {
      const response = await BranchesService.find(target)
      return response.data?.branch?.employee ?? null
    } catch {
      return undefined
    }
  }
  const nameOf = (employeeId) =>
    findEmployee(employeeId)
      .then((response) => response.data.employee.name)
      .catch(() => `el empleado #${employeeId}`)

  const run = async (action, message) => {
    try {
      setEmployee({ ...employee, branches: await action() })
      setBranchId(null)
      setErrors([])
      toast.success(message)
    } catch (error) {
      setErrors(error?.errors?.employee_id ?? error?.errors?.id ?? [])
      toast.error(errorReason(error))
    }
  }

  const assign = async () => {
    if (saving) return
    setSaving(true)
    const branch = found.current.get(branchId)
    const current = await currentOf(branchId)
    let message = `Quedará a cargo de ${employee.name}:`
    if (current === undefined) message = `Si ya tiene a alguien a cargo, ${employee.name} quedará en su lugar:`
    else if (current && current.id !== employee.id) message = `Está a cargo de ${await nameOf(current.id)}. ${employee.name} quedará en su lugar:`
    const ok = await confirm({ icon: 'question', title: 'Asignar Sucursal', message, emphasis: labelOf(branch), question: '¿Deseas continuar?', confirmText: 'Sí, asignar', cancelText: 'Cancelar' })
    if (ok) {
      await run(async () => {
        const response = await BranchesService.assignEmployee(branchId, employee.id)
        return [...branches, response.data?.branch ?? branch]
      }, 'Sucursal asignada con éxito')
    }
    setSaving(false)
  }

  // Quitar suelta a quien esté a cargo: si la sucursal ya pasó a otra persona, no se toca
  const remove = async (branch) => {
    if (saving) return
    setSaving(true)
    const ok = await confirm({
      icon: 'warning',
      title: 'Quitar Sucursal',
      message: `Dejará de estar a cargo de ${employee.name}:`,
      emphasis: labelOf(branch),
      question: 'La sucursal quedará sin nadie a cargo. ¿Deseas continuar?',
      confirmText: 'Sí, quitar',
      cancelText: 'No, cancelar',
      danger: true,
    })
    if (ok) {
      const current = await currentOf(branch.id)
      if (current !== undefined && current?.id !== employee.id) toast.error('La sucursal ya no está a su cargo: vuelve a abrir esta pantalla para actualizar.')
      else {
        await run(async () => {
          await BranchesService.removeEmployee(branch.id)
          return branches.filter((item) => item.id !== branch.id)
        }, 'Sucursal quitada con éxito')
      }
    }
    setSaving(false)
  }

  const hint = () => {
    if (!canList) return 'Necesitas el permiso de listar sucursales para elegirla.'
    if (!hasZones) return 'Primero asígnale una zona: la sucursal debe estar en sus zonas.'
    return 'Solo salen sucursales con impulso o exhibición de sus zonas, entre las que tú puedes ver.'
  }

  return (
    <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: 24 + NAV_SPACE + navInsetOf(insets) }]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <ParentLabel label={`Empleado: ${employee.name}`} style={{ marginBottom: 14 }} />

      {canAssign ? (
        <PageCard title="Asignar">
          <SearchSelectField
            icon="map-pin"
            label="Sucursal"
            required
            value={branchId}
            search={search}
            onChange={(next) => {
              setBranchId(next)
              setErrors([])
            }}
            errors={errors}
            placeholder="Seleccione una sucursal"
            disabled={!canList || !hasZones || saving}
          />
          <FieldHint>{hint()}</FieldHint>
          <Button icon="user-check" title="Asignar" onPress={assign} loading={saving} disabled={!branchId} />
        </PageCard>
      ) : null}

      <PageCard title="A su cargo" aside={<Text style={styles.text}>{`Asignadas: ${branches.length}`}</Text>}>
        {branches.map((branch, index) => (
          <ListRow
            key={branch.id}
            card={false}
            first={index === 0}
            icon="map-pin"
            title={labelOf(branch)}
            subtitle={[branch.address, serviceOf(branch)].filter(Boolean).join(' · ')}
            right={canRemove ? <Button variant="outline-danger" size="sm" icon="trash-2" title="Quitar" onPress={() => remove(branch)} disabled={saving} /> : null}
          />
        ))}
        {branches.length ? null : <Text style={styles.text}>No tiene sucursales a su cargo.</Text>}
      </PageCard>
    </ScrollView>
  )
}

export default EmployeeBranches
