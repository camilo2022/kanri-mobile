import AssignList from '../../components/AssignList'
import { useAuth } from '../../context/AuthContext'
import EmployeeZoningService from '../../services/employeeZoning.service'
import HeadquartersService from '../../services/headquarters.service'
import { findEmployee, withName } from './employee'

/** Sedes de un empleado (employees/Headquarters.js de la web): de ellas salen las zonas y las bodegas que se le pueden asignar. */
const toOption = (headquarter) => ({ key: `headquarter-${headquarter.id}`, id: headquarter.id, label: headquarter.name, detail: headquarter.address })

const loadHeadquarters = () => HeadquartersService.all({ with_trashed: false, column: 'name', dir: 'asc' }).then((response) => (response.data?.headquarters ?? []).map(toOption))
const assignedOf = (employee) => (employee.headquarters ?? []).map(toOption)

const EmployeeHeadquarters = ({ id }) => {
  const { can, user, reload } = useAuth()
  const canList = can('headquarters.all')

  // Si cambió sus propias sedes, la sede en uso se revisa con el usuario al día
  const refresh = (response) => {
    if (String(user?.employee?.id) === String(id)) reload().catch(() => {})
    return withName(response)
  }

  return (
    <AssignList
      action="Sedes del empleado"
      parent="Empleado"
      title="Sedes"
      note="Primero se le asigna la sede: solo se le pueden asignar las zonas y las bodegas de sus sedes."
      hint={canList ? undefined : 'Necesitas el permiso de listar sedes para asignar otras: aquí solo ves las que ya tiene.'}
      find={() => findEmployee(id)}
      itemKey="employee"
      load={canList ? loadHeadquarters : null}
      assignedOf={assignedOf}
      assign={(headquarter) => EmployeeZoningService.assignHeadquarter(id, headquarter.id).then(refresh)}
      remove={(headquarter) => EmployeeZoningService.removeHeadquarter(id, headquarter.id).then(refresh)}
      removeNote={() => 'También se le quitarán las zonas, subzonas y bodegas que no atienda otra de sus sedes. Las sucursales a su cargo no se quitan.'}
      canAssign={can('employees.headquarter.assign')}
      canRemove={can('employees.headquarter.remove')}
    />
  )
}

export default EmployeeHeadquarters
