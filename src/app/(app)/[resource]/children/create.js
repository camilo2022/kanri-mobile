import { CATALOGS } from '../../../../modules/catalogs'
import CrudForm from '../../../../components/crud/CrudForm'
import NotAvailable from '../../../../components/NotAvailable'
import { useRouteParams } from '../../../../navigation/params'

const ResourceChildCreate = () => {
  const { resource, id, name } = useRouteParams(['id'])
  const parent = CATALOGS[resource]
  const child = parent?.children
  // Muestra a qué registro pertenece (p. ej. "Categoría: JEAN" al crear una subcategoría)
  return child ? <CrudForm config={child} parentId={id} parentLabel={`${parent.singular}: ${name ?? `#${id}`}`} /> : <NotAvailable />
}

export default ResourceChildCreate
