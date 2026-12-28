import { useRef } from 'react'
import AssignList from '../../components/AssignList'
import { useAuth } from '../../context/AuthContext'
import EmployeeZoningService, { SUBZONE, ZONE } from '../../services/employeeZoning.service'
import HeadquartersService from '../../services/headquarters.service'
import ZonesService from '../../services/zones.service'
import { findEmployee, withName } from './employee'

/**
 * Zonas y subzonas de un empleado (employees/Zoning.js de la web). El backend solo acepta las que atienden sus sedes: con
 * permiso de consultar sedes se ofrecen exactamente esas; sin él, todas.
 *
 * Una zona que maneja subzonas nunca queda sola: al marcarla se escoge la subzona y se guarda con la ruta de la subzona (el
 * backend agrega las dos juntas), y al quitar la última subzona se quita también la zona.
 */
const zoneOption = (zone, served) => ({ key: `zone-${zone.id}`, id: zone.id, model_type: ZONE, label: zone.name, detail: 'Zona', settings: zone.settings, served })
const subzoneOption = (subzone, zone) => ({ key: `subzone-${subzone.id}`, id: subzone.id, model_type: SUBZONE, label: subzone.name, detail: 'Subzona', nested: !!zone })
const assignedOf = (employee) => [...(employee.zones ?? []).map((zone) => zoneOption(zone)), ...(employee.subzones ?? []).map((subzone) => subzoneOption(subzone))]
const body = ({ model_type, id }) => ({ model_type, model_id: id })

const unique = (items) => [...new Map(items.map((item) => [item.id, item])).values()].sort((a, b) => a.name.localeCompare(b.name))

const loadZones = () => ZonesService.all({ with_trashed: false, column: 'name', dir: 'asc' }).then((response) => response.data?.zones ?? [])
const loadHeadquarters = (headquarters) => Promise.all(headquarters.map(({ id }) => HeadquartersService.find(id).then((response) => response.data?.headquarter ?? {})))
const findZone = (zones, subzoneId) => zones.find((zone) => (zone.subzones ?? []).some((item) => item.id === subzoneId))

const toOptions = (served, zones, canFind) => {
  const offered = canFind ? unique(served.flatMap((headquarter) => headquarter.zones ?? [])) : zones
  const subzones = unique(canFind ? served.flatMap((headquarter) => headquarter.subzones ?? []) : zones.flatMap((zone) => zone.subzones ?? []))
  // Cada subzona va debajo de su zona; las que no se sabe de qué zona son, al final
  const listed = offered.flatMap((zone) => {
    const inside = subzones.filter((subzone) => findZone(zones, subzone.id)?.id === zone.id).map((subzone) => subzoneOption(subzone, findZone(zones, subzone.id)))
    return [zoneOption(zone, inside), ...inside]
  })
  const keys = new Set(listed.map((option) => option.key))
  return [...listed, ...subzones.map((subzone) => subzoneOption(subzone)).filter((option) => !keys.has(option.key))]
}

const hintOf = (canFind, canZones) => {
  if (canFind && canZones) return 'Si no sale ninguna zona, asígnale primero una sede que atienda zonas.'
  if (canFind) return 'Sin el permiso de listar zonas no se sabe de qué zona es cada subzona: no podrás quitar subzonas y, si la zona las maneja, marca directamente la subzona.'
  if (canZones) return 'Si no sale ninguna zona, asígnale primero una sede. Sin el permiso de consultar sedes ves todas las zonas, pero solo se aceptan las de sus sedes.'
  return 'Necesitas el permiso de consultar sedes o de listar zonas para asignar otras: aquí solo ves las que ya tiene.'
}

const EmployeeZoning = ({ id }) => {
  const { can } = useAuth()
  const canFind = can('headquarters.find')
  const canZones = can('zones.all')
  // Las opciones salen de las sedes del empleado: la lista espera la misma consulta del registro
  const request = useRef(null)
  // El empleado al día, para saber si una subzona es la última de su zona
  const employee = useRef({})
  const zones = useRef([])

  const keep = (response) => {
    const next = withName(response)
    employee.current = next.data?.employee ?? employee.current
    return next
  }
  const find = () => {
    request.current = findEmployee(id).then(keep)
    return request.current
  }
  const load = async () => {
    const response = await request.current
    const headquarters = response.data?.employee?.headquarters ?? []
    const [served, all] = await Promise.all([canFind ? loadHeadquarters(headquarters) : [], canZones ? loadZones() : []])
    zones.current = all
    // Sin sedes el backend no acepta ninguna zona
    return headquarters.length ? toOptions(served, all, canFind) : []
  }

  const choose = (item) => {
    if (item.model_type !== ZONE || !item.settings?.subzones) return null
    return {
      title: `Subzona de ${item.label}`,
      text: `La zona ${item.label} maneja subzonas: escoge la que atenderá ${employee.current.name}. Si cancelas, no se le asigna la zona.`,
      options: (item.served ?? []).map((subzone) => ({ value: subzone.id, label: subzone.label, item: subzone })),
      empty: canZones ? 'Sus sedes no atienden ninguna subzona de esta zona: primero agrega la subzona a la sede.' : 'Necesitas el permiso de listar zonas para escogerla aquí: cancela y marca directamente la subzona.',
    }
  }

  // La zona de una subzona, si es la única que tiene el empleado en ella
  const lastZone = ({ model_type, id: subzoneId }) => {
    const zone = model_type === SUBZONE ? findZone(zones.current, subzoneId) : null
    const others = (employee.current.subzones ?? []).some((subzone) => subzone.id !== subzoneId && findZone(zones.current, subzone.id)?.id === zone?.id)
    return zone && !others ? zone : null
  }

  const remove = async (item) => {
    // Sin su zona no se sabe si es la última subzona, y la zona podría quedar sola
    if (item.model_type === SUBZONE && !findZone(zones.current, item.id)) {
      throw { message: canZones ? 'No se sabe de qué zona es esta subzona: vuelve a abrir esta pantalla.' : 'Necesitas el permiso de listar zonas para quitar una subzona.' }
    }
    const zone = lastZone(item)
    return EmployeeZoningService.removeZoning(id, zone ? { model_type: ZONE, model_id: zone.id } : body(item)).then(keep)
  }

  const removeNote = (item) => {
    const branches = employee.current.branches?.length ?? 0
    const note = () => {
      if (item.model_type === ZONE) return 'También se le quitarán las subzonas de esa zona y, si la lidera, dejará de liderarla.'
      const zone = lastZone(item)
      if (zone) return `Es su única subzona de ${zone.name}: también se le quitará la zona y, si las lidera, dejará de liderarlas.`
      return 'Conserva la zona con sus otras subzonas y, si lidera la subzona, dejará de liderarla.'
    }
    return [note(), branches > 0 && `Las sucursales a su cargo (${branches}) no se quitan: si alguna es de ahí, quítala o reasígnala aparte.`].filter(Boolean).join(' ')
  }

  return (
    <AssignList
      action="Zonas del empleado"
      parent="Empleado"
      title="Zonas y subzonas"
      note="Si la zona maneja subzonas, al marcarla se escoge la subzona. Para darle otra subzona de la misma zona, marca esa subzona."
      hint={hintOf(canFind, canZones)}
      find={find}
      itemKey="employee"
      load={canFind || canZones ? load : null}
      assignedOf={assignedOf}
      assign={(item) => EmployeeZoningService.assignZoning(id, body(item)).then(keep)}
      remove={remove}
      removeNote={removeNote}
      choose={choose}
      canAssign={can('employees.zoning.assign')}
      canRemove={can('employees.zoning.remove')}
    />
  )
}

export default EmployeeZoning
