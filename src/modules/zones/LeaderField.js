import { useAuth } from '../../context/AuthContext'
import SearchSelectField from '../../components/SearchSelectField'
import { FieldHint } from '../../components/crud/RecordForm'
import UsersService from '../../services/users.service'
import { personName } from '../../utils/personName'

const toOption = (user, person) => {
  const name = personName(person)
  return { value: user.id, label: name ? `${name} (${user.username})` : user.username }
}

const searchUsers = (search) =>
  UsersService.all({ search, per_page: 20, page: 1, with_trashed: false }).then((response) => (response.data?.users ?? []).map((user) => toOption(user, user.employee?.person)))

/**
 * Líder de una zona o subzona (user_id): solo al editar. El backend exige que el empleado de ese usuario ya atienda la
 * zona. `record.user` llega sin su persona: el nombre sale de `record.employees`.
 */
const LeaderField = ({ form, record, place }) => {
  const { can } = useAuth()
  const canList = can('users.all')
  const user = record?.user
  const person = record?.employees?.find((employee) => employee.id === user?.employee_id)?.person

  return (
    <>
      <SearchSelectField
        icon="user"
        label="Líder"
        value={form.values.user_id}
        current={user ? toOption(user, person) : null}
        search={searchUsers}
        onChange={(next) => form.set('user_id', next)}
        errors={form.errorsOf('user_id')}
        placeholder="Sin líder"
        clearable
        disabled={!canList}
      />
      <FieldHint>{canList ? `Debe ser el usuario de un empleado que atiende la ${place}.` : 'Necesitas el permiso de listar usuarios para cambiarlo.'}</FieldHint>
    </>
  )
}

export default LeaderField
