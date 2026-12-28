import RecordCrudList from '../../components/crud/RecordCrudList'
import PackageTypesService from '../../services/packageTypes.service'

/** Listado de tipos de empaque (caja, bolsa, saco…): se elige uno al abrir cada paquete. */
const SORTS = [
  { column: 'id', label: 'ID' },
  { column: 'name', label: 'Nombre' },
  { column: 'description', label: 'Descripción' },
]

const PackageTypesList = () => (
  <RecordCrudList
    service={PackageTypesService}
    listKey="package_types"
    api="/package_types"
    basePath="/package_types"
    perm="package_types."
    title="Tipos de Empaque"
    singular="Tipo de Empaque"
    icon="package"
    sorts={SORTS}
    detail={(type) => type.description}
  />
)

export default PackageTypesList
