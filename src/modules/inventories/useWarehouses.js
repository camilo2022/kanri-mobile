import { useAuth } from '../../context/AuthContext'
import { nameWithCode } from '../../utils/nameWithCode'

const NONE = []

/** Bodegas que el usuario puede consultar en una sede: las que tiene asignadas y son de ella. */
const useWarehouses = (headquarterId) => {
  const { user } = useAuth()
  const options = (user?.employee?.warehouses ?? NONE)
    .filter((warehouse) => warehouse.headquarters?.some((headquarter) => headquarter.id === headquarterId))
    .map((warehouse) => ({ value: warehouse.id, label: nameWithCode(warehouse), code: warehouse.settings?.code ?? warehouse.name }))

  return { options, loading: false, exact: true }
}

export default useWarehouses
