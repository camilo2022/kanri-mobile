import { useRouter } from 'expo-router'
import { useAuth } from '../../../../context/AuthContext'
import RecordCrudList from '../../../../components/crud/RecordCrudList'
import { FieldHint } from '../../../../components/crud/RecordForm'
import BranchesService from '../../../../services/branches.service'
import { open } from '../../../../navigation/params'
import { phoneLabel } from '../../contact'

/**
 * Sucursales de una razón social (Branches.js de la web). El backend solo devuelve las que están en las zonas del empleado
 * del usuario.
 *
 * @param {{ id, name }} company
 */
const SORTS = [
  { column: 'id', label: 'ID' },
  { column: 'code', label: 'Número' },
  { column: 'name', label: 'Nombre' },
  { column: 'address', label: 'Dirección' },
]

const BASE = '/customers/companies/branches'

const BranchesList = ({ company }) => {
  const router = useRouter()
  const { can } = useAuth()
  const canEmployee = can('branches.find') && (can('branches.employee.assign') || can('branches.employee.remove'))

  return (
    <RecordCrudList
      service={BranchesService}
      listKey="branches"
      api={BASE}
      basePath={BASE}
      perm="branches."
      title="Sucursales"
      singular="Sucursal"
      feminine
      icon="home"
      sorts={SORTS}
      parent={{ ...company, label: 'Razón social' }}
      header={<FieldHint>Solo se muestran las sucursales de las zonas que tienes asignadas como empleado.</FieldHint>}
      nameOf={(branch) => `${branch.code} - ${branch.name}`}
      detail={(branch) => [branch.address, branch.location?.name].filter(Boolean).join(' · ')}
      tags={(branch) => [
        { label: 'Zona', value: branch.location?.zone?.name },
        { label: 'Subzona', value: branch.location?.subzone?.name },
        { label: 'Rango', value: branch.range?.name },
        { label: 'Teléfono', value: phoneLabel(branch) },
        ...(branch.has_impulse ? ['Impulso'] : []),
        ...(branch.has_display ? ['Exhibición'] : []),
      ]}
      actions={(branch, params) => [
        {
          icon: 'user-check',
          label: 'Impulsadora',
          disabled: !!branch.deleted_at || !canEmployee,
          onPress: () => open(router, `${BASE}/employee`, params),
        },
      ]}
    />
  )
}

export default BranchesList
