import SupplierEditForm from '../../../../modules/suppliers/Edit'
import { useRouteParams } from '../../../../navigation/params'

// Editar proveedor (/supplier_types/suppliers/edit). `id` es el tipo y `childId` el proveedor; llegan por memoria
const SupplierEdit = () => {
  const { id, childId } = useRouteParams(['id', 'childId'])
  return <SupplierEditForm typeId={id} id={childId} />
}

export default SupplierEdit
