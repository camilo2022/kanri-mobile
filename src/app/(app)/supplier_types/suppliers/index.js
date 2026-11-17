import CrudList from '../../../../components/crud/CrudList'
import { SUPPLIERS } from '../../../../modules/suppliers/config'
import { useRouteParams } from '../../../../navigation/params'

// Proveedores de un tipo: GET /typification/supplier_types/suppliers/all/{id del tipo}
// `id` es el tipo de proveedor y llega por memoria (ver navigation/params.js); `name` sirve para el subtítulo
const Suppliers = () => {
  const { id, name } = useRouteParams(['id'])
  return (
    <CrudList
      config={SUPPLIERS}
      basePath="/supplier_types/suppliers"
      parentId={id}
      subtitle={`Tipo de Proveedor: ${name ?? `#${id}`}`}
    />
  )
}

export default Suppliers
