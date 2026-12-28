import { useRouter } from 'expo-router'
import { useAuth } from '../../../context/AuthContext'
import RecordCrudList from '../../../components/crud/RecordCrudList'
import CompaniesService from '../../../services/companies.service'
import { open } from '../../../navigation/params'
import { phoneLabel } from '../contact'

/**
 * Razones sociales de un cliente (Companies.js de la web). Además del CRUD: configuración comercial y sucursales.
 *
 * @param {{ id, name }} customer
 */
const SORTS = [
  { column: 'id', label: 'ID' },
  { column: 'name', label: 'Razón social' },
  { column: 'document', label: 'Documento' },
  { column: 'email', label: 'Correo' },
  { column: 'phone', label: 'Teléfono' },
]

const BASE = '/customers/companies'

const CompaniesList = ({ customer }) => {
  const router = useRouter()
  const { can } = useAuth()

  return (
    <RecordCrudList
      service={CompaniesService}
      listKey="companies"
      api={BASE}
      basePath={BASE}
      perm="companies."
      title="Razones Sociales"
      singular="Razón Social"
      feminine
      icon="briefcase"
      sorts={SORTS}
      parent={{ ...customer, label: 'Cliente' }}
      tags={(company) => [
        { label: 'Correo', value: company.email },
        { label: 'Teléfono', value: phoneLabel(company) },
      ]}
      lines={(company) => [
        { label: 'Tipo de persona', value: company.document_type?.person_type?.[0]?.name },
        { label: 'Tipo de documento', value: company.document_type?.name },
        { label: 'Documento', value: company.document },
        { label: 'Nivel', value: company.level?.name },
      ]}
      actions={(company, params) => [
        {
          icon: 'settings',
          label: 'Configuración',
          disabled: !!company.deleted_at || !can('companies.find') || !can('companies.settings'),
          onPress: () => open(router, `${BASE}/settings`, params),
        },
        {
          icon: 'home',
          label: 'Sucursales',
          disabled: !!company.deleted_at || !can('branches.all'),
          onPress: () => open(router, `${BASE}/branches`, { id: company.id, name: company.name }),
        },
      ]}
    />
  )
}

export default CompaniesList
