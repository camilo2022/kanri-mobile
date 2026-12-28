import HeadquarterZoning from '../../../../modules/headquarters/Zoning'
import { useRouteParams } from '../../../../navigation/params'

// Zonas y subzonas de una sede (/enterprises/headquarters/zoning). El id llega por memoria (ver navigation/params.js)
const HeadquarterZoningScreen = () => {
  const { id } = useRouteParams(['id'])
  return id ? <HeadquarterZoning id={id} /> : null
}

export default HeadquarterZoningScreen
