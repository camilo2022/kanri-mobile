import SupplierForm from '../../../../modules/suppliers/SupplierForm'
import { useRouteParams } from '../../../../navigation/params'

// Crear proveedor del tipo indicado (/supplier_types/suppliers/create). `id` es el tipo y llega por memoria
const SupplierCreate = () => {
  const { id } = useRouteParams(['id'])
  return <SupplierForm typeId={id} />
}

export default SupplierCreate
