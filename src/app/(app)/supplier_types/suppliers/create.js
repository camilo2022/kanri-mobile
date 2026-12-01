import SupplierCreateForm from '../../../../modules/suppliers/Create'
import { useRouteParams } from '../../../../navigation/params'

// Crear proveedor del tipo indicado (/supplier_types/suppliers/create). `id` es el tipo y llega por memoria
const SupplierCreate = () => {
  const { id } = useRouteParams(['id'])
  return <SupplierCreateForm typeId={id} />
}

export default SupplierCreate
