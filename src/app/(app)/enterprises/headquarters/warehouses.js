import HeadquarterWarehouses from '../../../../modules/headquarters/Warehouses'
import { useRouteParams } from '../../../../navigation/params'

// Bodegas de una sede (/enterprises/headquarters/warehouses). El id llega por memoria (ver navigation/params.js)
const HeadquarterWarehousesScreen = () => {
  const { id } = useRouteParams(['id'])
  return id ? <HeadquarterWarehouses id={id} /> : null
}

export default HeadquarterWarehousesScreen
