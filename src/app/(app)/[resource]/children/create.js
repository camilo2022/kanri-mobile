import { CATALOGS } from '../../../../modules/catalogs'
import CrudForm from '../../../../components/crud/CrudForm'
import NotAvailable from '../../../../components/NotAvailable'
import { useRouteParams } from '../../../../navigation/params'

const ResourceChildCreate = () => {
  const { resource, id } = useRouteParams(['id'])
  const child = CATALOGS[resource]?.children
  return child ? <CrudForm config={child} parentId={id} /> : <NotAvailable />
}

export default ResourceChildCreate
