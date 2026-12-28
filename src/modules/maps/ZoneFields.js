import { SelectField } from '../../components/forms'

/** Zona y, solo si la zona elegida tiene, subzona. Las zonas llegan con el mapa (`zones`). */
const ZoneFields = ({ zones = [], value, onChange }) => {
  const subzones = (zones.find((zone) => zone.id === value.zone_id)?.subzones ?? []).map((subzone) => ({ value: subzone.id, label: subzone.name }))
  return (
    <>
      <SelectField
        icon="map"
        label="Zona"
        options={zones.map((zone) => ({ value: zone.id, label: zone.name }))}
        value={value.zone_id}
        onChange={(zone_id) => onChange(zone_id ?? null)}
        placeholder="Todas las zonas"
        clearable
      />
      {subzones.length ? (
        <SelectField key={value.zone_id} icon="layers" label="Subzona" options={subzones} value={value.subzone_id} onChange={(subzone_id) => onChange(value.zone_id, subzone_id ?? null)} placeholder="Todas las subzonas" clearable />
      ) : null}
    </>
  )
}

export default ZoneFields
