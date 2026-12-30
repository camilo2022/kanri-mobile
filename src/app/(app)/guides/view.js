import GuideView from '../../../modules/guides/GuideView'
import { useRouteParams } from '../../../navigation/params'

// Videos de guía de un rol, con el reproductor
const GuidesView = () => {
  const { id } = useRouteParams(['id'])
  return <GuideView id={id} />
}

export default GuidesView
