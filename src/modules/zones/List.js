import { useRouter } from 'expo-router'
import { useAuth } from '../../context/AuthContext'
import RecordCrudList from '../../components/crud/RecordCrudList'
import ZonesService from '../../services/zones.service'
import { open } from '../../navigation/params'

/**
 * Listado de zonas (Zones.js de la web). Además del CRUD: "Ciudades y vendedores" y, si la zona maneja subzonas,
 * "Subzonas".
 */
const SORTS = [
  { column: 'id', label: 'ID' },
  { column: 'name', label: 'Nombre' },
  { column: 'description', label: 'Descripción' },
]

const ZonesList = () => {
  const router = useRouter()
  const { can } = useAuth()

  return (
    <RecordCrudList
      service={ZonesService}
      listKey="zones"
      api="/zones"
      basePath="/zones"
      perm="zones."
      title="Zonas"
      singular="Zona"
      feminine
      icon="map"
      sorts={SORTS}
      detail={(zone) => zone.description}
      tags={(zone) => [{ label: 'Subzonas', value: zone.settings?.subzones ? zone.subzones?.map((subzone) => subzone.name).join(', ') : null }]}
      actions={(zone, params) => [
        {
          icon: 'map-pin',
          label: 'Ciudades y vendedores',
          disabled: !!zone.deleted_at || !can('zones.find'),
          onPress: () => open(router, '/zones/cities', params),
        },
        ...(zone.settings?.subzones
          ? [
              {
                icon: 'layers',
                label: 'Subzonas',
                disabled: !!zone.deleted_at || !can('subzones.all'),
                onPress: () => open(router, '/zones/subzones', { id: zone.id, name: zone.name }),
              },
            ]
          : []),
      ]}
    />
  )
}

export default ZonesList
