import { useLocalSearchParams } from 'expo-router'
import { CATALOGS } from '../../../modules/catalogs'
import CrudForm from '../../../components/crud/CrudForm'
import NotAvailable from '../../../components/NotAvailable'

const ResourceCreate = () => {
  const { resource } = useLocalSearchParams()
  const config = CATALOGS[resource]
  // Los catálogos de solo lectura (países) no tienen formulario de crear
  return config && !config.noCreate ? <CrudForm config={config} /> : <NotAvailable />
}

export default ResourceCreate
