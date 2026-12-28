import { useRouter } from 'expo-router'
import RecordCrudList from '../../components/crud/RecordCrudList'
import { useAuth } from '../../context/AuthContext'
import { open } from '../../navigation/params'
import HeadquartersService from '../../services/headquarters.service'
import { phoneLabel } from '../customers/contact'

/**
 * Sedes de una empresa (Headquarters.js de la web). Además del CRUD: bodegas de la sede y zonas que atiende.
 *
 * @param {{ id, name, country_id }} enterprise
 */
const SORTS = [
  { column: 'id', label: 'ID' },
  { column: 'code', label: 'Código' },
  { column: 'name', label: 'Nombre' },
  { column: 'address', label: 'Dirección' },
]

const BASE = '/enterprises/headquarters'

const HeadquartersList = ({ enterprise }) => {
  const router = useRouter()
  const { can } = useAuth()

  return (
    <RecordCrudList
      service={HeadquartersService}
      listKey="headquarters"
      api={BASE}
      basePath={BASE}
      perm="headquarters."
      title="Sedes"
      singular="Sede"
      feminine
      icon="map-pin"
      sorts={SORTS}
      parent={{ id: enterprise.id, name: enterprise.name, label: 'Empresa', params: { country_id: enterprise.country_id } }}
      nameOf={(headquarter) => [headquarter.code, headquarter.name].filter(Boolean).join(' - ')}
      detail={(headquarter) => [headquarter.address, headquarter.neighborhood].filter(Boolean).join(', ')}
      tags={(headquarter) => [
        { label: 'Tel.', value: phoneLabel(headquarter) },
      ]}
      actions={(headquarter) => [
        {
          icon: 'archive',
          label: 'Bodegas de la sede',
          disabled: !!headquarter.deleted_at || !can('headquarters.find'),
          onPress: () => open(router, `${BASE}/warehouses`, { id: headquarter.id }),
        },
        {
          icon: 'map',
          label: 'Zonas y subzonas',
          disabled: !!headquarter.deleted_at || !can('headquarters.find'),
          onPress: () => open(router, `${BASE}/zoning`, { id: headquarter.id }),
        },
      ]}
    />
  )
}

export default HeadquartersList
