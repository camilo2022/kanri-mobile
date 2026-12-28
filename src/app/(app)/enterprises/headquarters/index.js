import HeadquartersList from '../../../../modules/headquarters/List'
import { useRouteParams } from '../../../../navigation/params'

// Sedes de una empresa (/enterprises/headquarters). La empresa llega por memoria (ver navigation/params.js)
const EnterpriseHeadquartersScreen = () => {
  const { id, name, country_id } = useRouteParams(['id'])
  return id ? <HeadquartersList enterprise={{ id, name, country_id }} /> : null
}

export default EnterpriseHeadquartersScreen
