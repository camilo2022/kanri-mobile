import { useLocalSearchParams, useRouter } from 'expo-router'
import { CATALOGS } from '../../../modules/catalogs'
import CrudList from '../../../components/crud/CrudList'
import NotAvailable from '../../../components/NotAvailable'
import { open } from '../../../navigation/params'

// Listado de cualquier catálogo definido en modules/catalogs.js (la ruta es el `url` del menú: /areas, /genders…)
const Resource = () => {
  const { resource } = useLocalSearchParams()
  const router = useRouter()
  const config = CATALOGS[resource]
  if (!config) return <NotAvailable />

  return (
    <CrudList
      config={config}
      basePath={`/${resource}`}
      onChildren={
        config.children
          ? (row) => open(router, `/${resource}/children`, { id: row.id, name: row.name })
          : undefined
      }
    />
  )
}

export default Resource
