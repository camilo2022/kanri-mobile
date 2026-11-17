import SupplierTypeForm from '../../../modules/suppliers/SupplierTypeForm'
import { useRouteParams } from '../../../navigation/params'

// Editar tipo de proveedor (/supplier_types/edit). El id llega por memoria (ver navigation/params.js)
const SupplierTypeEdit = () => {
  const { id } = useRouteParams(['id'])
  return <SupplierTypeForm id={id} />
}

export default SupplierTypeEdit
