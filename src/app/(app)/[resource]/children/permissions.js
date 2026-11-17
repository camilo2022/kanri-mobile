import { CATALOGS } from '../../../../modules/catalogs'
import NotAvailable from '../../../../components/NotAvailable'
import PositionPermissions from '../../../../modules/positions/PositionPermissions'
import { useRouteParams } from '../../../../navigation/params'

// "Gestionar permisos" de un cargo (/areas/children/permissions): `id` = área, `childId` = cargo.
// Solo aplica a los cargos (CATALOGS.areas.children); el resto de sub-catálogos no tiene permisos propios
const ResourceChildPermissions = () => {
  const { resource, childId } = useRouteParams(['childId'])
  const child = CATALOGS[resource]?.children
  if (resource !== 'areas' || !child) return <NotAvailable />
  return <PositionPermissions config={child} id={childId} />
}

export default ResourceChildPermissions
