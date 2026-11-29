import { CATALOGS } from '../../../modules/catalogs'
import CrudForm from '../../../components/crud/CrudForm'
import NotAvailable from '../../../components/NotAvailable'
import { useRouteParams } from '../../../navigation/params'

// Editar un registro del catálogo (/areas/edit). El id llega por memoria (ver navigation/params.js), no por la ruta
const ResourceEdit = () => {
  const { resource, id } = useRouteParams(['id'])
  const config = CATALOGS[resource]
  // Los catálogos de solo lectura (países) no tienen formulario de editar
  return config && !config.noEdit ? <CrudForm config={config} id={id} /> : <NotAvailable />
}

export default ResourceEdit
