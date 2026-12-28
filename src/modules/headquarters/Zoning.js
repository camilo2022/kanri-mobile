import { useRef } from 'react'
import AssignList from '../../components/AssignList'
import { useAuth } from '../../context/AuthContext'
import HeadquartersService from '../../services/headquarters.service'
import ZonesService from '../../services/zones.service'

/**
 * Zonas y subzonas que atiende una sede (headquarters/Zoning.js de la web). El backend pide la clase completa del modelo.
 * Una zona que maneja subzonas no se marca sola: sale un interruptor por cada subzona, y la zona va con ella.
 */
const ZONE = 'App\\Models\\Zone'
const SUBZONE = 'App\\Models\\Subzone'

const zoneOption = (zone) => ({ key: `zone-${zone.id}`, id: zone.id, model_type: ZONE, label: zone.name, detail: 'Zona' })
const subzoneOption = (subzone, zone) => ({ key: `subzone-${subzone.id}`, id: subzone.id, model_type: SUBZONE, label: subzone.name, detail: zone ? `Subzona de ${zone.name}` : 'Subzona', zone })

const loadZones = () =>
  ZonesService.all({ with_trashed: false, column: 'name', dir: 'asc' }).then((response) =>
    (response.data?.zones ?? []).flatMap((zone) => (zone.settings?.subzones ? (zone.subzones ?? []).map((subzone) => subzoneOption(subzone, zone)) : [zoneOption(zone)])),
  )
// La zona que maneja subzonas ya se ve en cada una de ellas
const assignedOf = (headquarter) => [
  ...(headquarter.zones ?? []).filter((zone) => !zone.settings?.subzones).map(zoneOption),
  ...(headquarter.subzones ?? []).map((subzone) => subzoneOption(subzone)),
]
const body = ({ model_type, id }) => ({ model_type, model_id: id })

const HeadquarterZoning = ({ id }) => {
  const { can } = useAuth()
  const canList = can('zones.all')
  // La sede al día, para saber si una subzona es la última de su zona
  const headquarter = useRef({})

  const keep = (response) => {
    headquarter.current = response.data?.headquarter ?? headquarter.current
    return response
  }

  // Al quitar la última subzona se quita también la zona
  const remove = (item) => {
    const others = (headquarter.current.subzones ?? []).some((subzone) => subzone.id !== item.id && item.zone?.subzones?.some(({ id: subzoneId }) => subzoneId === subzone.id))
    return HeadquartersService.removeZoning(id, item.zone && !others ? { model_type: ZONE, model_id: item.zone.id } : body(item)).then(keep)
  }

  return (
    <AssignList
      action="Zonas de la sede"
      parent="Sede"
      title="Zonas y Subzonas Asociadas"
      confirmRemove={false}
      hint={canList ? undefined : 'Necesitas el permiso de listar zonas para cambiarlas: aquí solo ves las que ya tiene.'}
      find={() => HeadquartersService.find(id).then(keep)}
      itemKey="headquarter"
      load={canList ? loadZones : null}
      assignedOf={assignedOf}
      assign={(item) => HeadquartersService.assignZoning(id, body(item)).then(keep)}
      remove={remove}
      canAssign={canList && can('headquarters.zoning.assign')}
      canRemove={canList && can('headquarters.zoning.remove')}
    />
  )
}

export default HeadquarterZoning
