import { useRouter } from 'expo-router'
import { useAuth } from '../../../context/AuthContext'
import RecordCrudList from '../../../components/crud/RecordCrudList'
import SubzonesService from '../../../services/subzones.service'
import { open } from '../../../navigation/params'

/** Subzonas de una zona (Subzones.js de la web). */
const SORTS = [
  { column: 'id', label: 'ID' },
  { column: 'name', label: 'Nombre' },
  { column: 'description', label: 'Descripción' },
]

const SubzonesList = ({ zoneId, zoneName }) => {
  const router = useRouter()
  const { can } = useAuth()

  return (
    <RecordCrudList
      service={SubzonesService}
      listKey="subzones"
      api="/zones/subzones"
      basePath="/zones/subzones"
      perm="subzones."
      title="Subzonas"
      singular="Subzona"
      feminine
      icon="layers"
      sorts={SORTS}
      parent={{ id: zoneId, name: zoneName, label: 'Zona' }}
      detail={(subzone) => subzone.description}
      actions={(subzone, params) => [
        {
          icon: 'map-pin',
          label: 'Ciudades y vendedores',
          disabled: !!subzone.deleted_at || !can('subzones.find'),
          onPress: () => open(router, '/zones/subzones/cities', params),
        },
      ]}
    />
  )
}

export default SubzonesList
