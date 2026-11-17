import SupplierForm from '../../../../modules/suppliers/SupplierForm'
import { useRouteParams } from '../../../../navigation/params'

// Editar proveedor (/supplier_types/suppliers/edit). `id` es el tipo y `childId` el proveedor; llegan por memoria
const SupplierEdit = () => {
  const { id, childId } = useRouteParams(['id', 'childId'])
  return <SupplierForm typeId={id} id={childId} />
}

export default SupplierEdit
