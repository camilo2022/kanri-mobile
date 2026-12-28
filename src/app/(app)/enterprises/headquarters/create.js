import HeadquarterForm from '../../../../modules/headquarters/Form'
import { useRouteParams } from '../../../../navigation/params'

// Crear sede (/enterprises/headquarters/create). La empresa llega por memoria
const HeadquarterCreateScreen = () => {
  const { id, name, country_id } = useRouteParams(['id'])
  return id ? <HeadquarterForm enterprise={{ id, name, country_id }} /> : null
}

export default HeadquarterCreateScreen
