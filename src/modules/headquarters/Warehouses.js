import AssignList from '../../components/AssignList'
import { useAuth } from '../../context/AuthContext'
import HeadquartersService from '../../services/headquarters.service'
import WarehousesService from '../../services/warehouses.service'

/** Bodegas de una sede (headquarters/Warehouses.js de la web). */
const toOption = (warehouse) => ({
  key: `warehouse-${warehouse.id}`,
  id: warehouse.id,
  label: [warehouse.settings?.code, warehouse.name].filter(Boolean).join(' - '),
  detail: warehouse.description,
})

const loadWarehouses = () => WarehousesService.all({ with_trashed: false, column: 'name', dir: 'asc' }).then((response) => (response.data?.warehouses ?? []).map(toOption))
const assignedOf = (headquarter) => (headquarter.warehouses ?? []).map(toOption)

const HeadquarterWarehouses = ({ id }) => {
  const { can } = useAuth()
  const canList = can('warehouses.all')
  return (
    <AssignList
      action="Bodegas de la sede"
      parent="Sede"
      title="Bodegas Asociadas"
      confirmRemove={false}
      hint={canList ? undefined : 'Necesitas el permiso de listar bodegas para asignar otras: aquí solo ves las que ya tiene.'}
      find={() => HeadquartersService.find(id)}
      itemKey="headquarter"
      load={canList ? loadWarehouses : null}
      assignedOf={assignedOf}
      assign={(warehouse) => HeadquartersService.assignWarehouse(id, warehouse.id)}
      remove={(warehouse) => HeadquartersService.removeWarehouse(id, warehouse.id)}
      canAssign={can('headquarters.warehouse.assign')}
      canRemove={can('headquarters.warehouse.remove')}
    />
  )
}

export default HeadquarterWarehouses
