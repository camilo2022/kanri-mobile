import SuppliersList from '../../../../modules/suppliers/List'
import { useRouteParams } from '../../../../navigation/params'

// Proveedores de un tipo: GET /typification/supplier_types/suppliers/all/{id del tipo}
// `id` es el tipo de proveedor y llega por memoria (ver navigation/params.js); `name` sirve para el subtítulo
const Suppliers = () => {
  const { id, name } = useRouteParams(['id'])
  return <SuppliersList parentId={id} parentName={name} subtitle={`Tipo de Proveedor: ${name ?? `#${id}`}`} />
}

export default Suppliers
