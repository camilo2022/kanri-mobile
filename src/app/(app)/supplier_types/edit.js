import SupplierTypeEditForm from '../../../modules/suppliers/types/Edit'
import { useRouteParams } from '../../../navigation/params'

// Editar tipo de proveedor (/supplier_types/edit). El id llega por memoria (ver navigation/params.js)
const SupplierTypeEdit = () => {
  const { id } = useRouteParams(['id'])
  return <SupplierTypeEditForm id={id} />
}

export default SupplierTypeEdit
