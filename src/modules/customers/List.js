import { useRouter } from 'expo-router'
import { useAuth } from '../../context/AuthContext'
import RecordCrudList from '../../components/crud/RecordCrudList'
import CustomersService from '../../services/customers.service'
import { open } from '../../navigation/params'

/** Listado de clientes (Customers.js de la web), con acceso a sus razones sociales. */
const SORTS = [
  { column: 'id', label: 'ID' },
  { column: 'name', label: 'Nombre' },
]

const CustomersList = () => {
  const router = useRouter()
  const { can } = useAuth()

  return (
    <RecordCrudList
      service={CustomersService}
      listKey="customers"
      api="/customers"
      basePath="/customers"
      perm="customers."
      title="Clientes"
      singular="Cliente"
      icon="users"
      sorts={SORTS}
      actions={(customer) => [
        {
          icon: 'briefcase',
          label: 'Razones sociales',
          disabled: !!customer.deleted_at || !can('companies.all'),
          onPress: () => open(router, '/customers/companies', { id: customer.id, name: customer.name }),
        },
      ]}
    />
  )
}

export default CustomersList
