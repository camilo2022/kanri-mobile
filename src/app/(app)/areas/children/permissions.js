import { CATALOGS } from '../../../../modules/catalogs'
import PositionPermissions from '../../../../modules/positions/PositionPermissions'
import { useRouteParams } from '../../../../navigation/params'

// "Gestionar permisos" de un cargo (/areas/children/permissions): `id` = área, `childId` = cargo
const PositionPermissionsScreen = () => {
  const { childId } = useRouteParams(['childId'])
  return <PositionPermissions config={CATALOGS.areas.children} id={childId} />
}

export default PositionPermissionsScreen
