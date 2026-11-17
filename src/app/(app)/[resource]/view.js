import { CATALOGS } from '../../../modules/catalogs'
import NotAvailable from '../../../components/NotAvailable'
import RolePermissionsView from '../../../components/crud/RolePermissionsView'
import { useRouteParams } from '../../../navigation/params'

// "Visualizar" de los catálogos que lo tienen (config.viewAction). Hoy: Roles → sus permisos
const ResourceView = () => {
  const { resource, id } = useRouteParams(['id'])
  if (resource === 'roles' && CATALOGS.roles?.viewAction) return <RolePermissionsView id={id} />
  return <NotAvailable />
}

export default ResourceView
