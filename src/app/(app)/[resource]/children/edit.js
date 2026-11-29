import { CATALOGS } from '../../../../modules/catalogs'
import CrudForm from '../../../../components/crud/CrudForm'
import NotAvailable from '../../../../components/NotAvailable'
import { useRouteParams } from '../../../../navigation/params'

// `id` es el registro padre y `childId` el del sub-catálogo
const ResourceChildEdit = () => {
  const { resource, id, childId, name } = useRouteParams(['id', 'childId'])
  const parent = CATALOGS[resource]
  const child = parent?.children
  return child ? <CrudForm config={child} id={childId} parentId={id} parentLabel={`${parent.singular}: ${name ?? `#${id}`}`} /> : <NotAvailable />
}

export default ResourceChildEdit
