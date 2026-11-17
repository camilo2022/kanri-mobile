import { CATALOGS } from '../../../../modules/catalogs'
import CrudForm from '../../../../components/crud/CrudForm'
import NotAvailable from '../../../../components/NotAvailable'
import { useRouteParams } from '../../../../navigation/params'

// `id` es el registro padre y `childId` el del sub-catálogo
const ResourceChildEdit = () => {
  const { resource, id, childId } = useRouteParams(['id', 'childId'])
  const child = CATALOGS[resource]?.children
  return child ? <CrudForm config={child} id={childId} parentId={id} /> : <NotAvailable />
}

export default ResourceChildEdit
