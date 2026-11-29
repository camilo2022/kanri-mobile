import { CATALOGS } from '../../../../modules/catalogs'
import CrudList from '../../../../components/crud/CrudList'
import NotAvailable from '../../../../components/NotAvailable'
import { useRouteParams } from '../../../../navigation/params'

// Sub-catálogo de un registro (/areas/children): cargos de un área, subcategorías de una categoría.
// `id` es el registro padre y llega por memoria (ver navigation/params.js)
const ResourceChildren = () => {
  const { resource, id, name } = useRouteParams(['id'])
  const parent = CATALOGS[resource]
  if (!parent?.children) return <NotAvailable />

  return (
    <CrudList
      config={{ ...parent.children }}
      basePath={`/${resource}/children`}
      parentId={id}
      parentName={name}
      subtitle={`${parent.singular}: ${name ?? `#${id}`}`}
    />
  )
}

export default ResourceChildren
