import RecordCrudList from '../../components/crud/RecordCrudList'
import WarehousesService from '../../services/warehouses.service'

/** Listado de bodegas (Warehouses.js de la web). Las sedes de una bodega se asignan desde la sede. */
const SORTS = [
  { column: 'id', label: 'ID' },
  { column: 'name', label: 'Nombre' },
  { column: 'description', label: 'Descripción' },
]

const WarehousesList = () => (
  <RecordCrudList
    service={WarehousesService}
    listKey="warehouses"
    api="/warehouses"
    basePath="/warehouses"
    perm="warehouses."
    title="Bodegas"
    singular="Bodega"
    feminine
    icon="archive"
    sorts={SORTS}
    detail={(warehouse) => warehouse.description}
    tags={(warehouse) => [
      { label: 'Código', value: warehouse.settings?.code },
      { label: 'Carga masiva', value: warehouse.settings?.bulk_upload ? 'Sí' : 'No' },
      ...(warehouse.settings?.syncs ?? []).map((sync) => ({ label: sync.system.toUpperCase(), value: sync.code })),
    ]}
    lines={(warehouse) => [{ label: 'Sedes', value: warehouse.headquarters?.map((headquarter) => headquarter.code).join(', ') }]}
  />
)

export default WarehousesList
