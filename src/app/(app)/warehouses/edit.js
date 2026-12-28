import WarehouseForm from '../../../modules/warehouses/Form'
import { useRouteParams } from '../../../navigation/params'

// Editar bodega (/warehouses/edit). `childId` es el registro y llega por memoria (ver navigation/params.js)
const WarehouseFormScreen = () => {
  const { childId } = useRouteParams(['childId'])
  return childId ? <WarehouseForm id={childId} /> : null
}

export default WarehouseFormScreen
