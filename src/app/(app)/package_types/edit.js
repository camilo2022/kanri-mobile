import PackageTypeForm from '../../../modules/packageTypes/Form'
import { useRouteParams } from '../../../navigation/params'

// El id llega por memoria (ver navigation/params.js)
const PackageTypeEditScreen = () => {
  const { childId } = useRouteParams(['childId'])
  return childId ? <PackageTypeForm id={childId} /> : null
}

export default PackageTypeEditScreen
