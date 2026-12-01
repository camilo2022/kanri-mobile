import WashTonesEdit from '../../../modules/washTones/Edit'
import { useRouteParams } from '../../../navigation/params'

// Editar tono de lavado (/wash_tones/edit). El id llega por memoria (ver navigation/params.js)
const WashTonesEditScreen = () => {
  const { id } = useRouteParams(['id'])
  return <WashTonesEdit id={id} />
}

export default WashTonesEditScreen
