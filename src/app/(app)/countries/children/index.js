import DepartmentsList from '../../../../modules/countries/departments/List'
import { useRouteParams } from '../../../../navigation/params'

// Departamentos de un país (/countries/children). `id` es el país y llega por memoria (ver navigation/params.js)
const DepartmentsListScreen = () => {
  const { id, name } = useRouteParams(['id'])
  return <DepartmentsList parentId={id} parentName={name} subtitle={`País: ${name ?? `#${id}`}`} />
}

export default DepartmentsListScreen
