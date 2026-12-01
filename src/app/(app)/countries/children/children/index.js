import CitiesList from '../../../../../modules/countries/departments/cities/List'
import { useRouteParams } from '../../../../../navigation/params'

// Ciudades de un departamento (/countries/children/children): `id` = país, `childId` = departamento
const CitiesListScreen = () => {
  const { childId, name, childName } = useRouteParams(['childId'])
  return <CitiesList parentId={childId} subtitle={`País: ${name ?? '—'} · Departamento: ${childName ?? `#${childId}`}`} />
}

export default CitiesListScreen
