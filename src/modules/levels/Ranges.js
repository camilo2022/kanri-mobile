import AssignList from '../../components/AssignList'
import { useAuth } from '../../context/AuthContext'
import LevelsService from '../../services/levels.service'
import RangesService from '../../services/ranges.service'

/** Rangos de un nivel (levels/Ranges.js de la web): se marcan con un interruptor, como las tallas de una marca. */
const toOption = (range) => ({
  key: `range-${range.id}`,
  id: range.id,
  label: range.name,
  detail: range.settings?.max_percent === undefined ? null : `Hasta el ${range.settings.max_percent} %`,
})

const loadRanges = () => RangesService.all({ with_trashed: false, column: 'name', dir: 'asc' }).then((response) => (response.data?.ranges ?? []).map(toOption))
const assignedOf = (level) => (level.ranges ?? []).map(toOption)

const LevelRanges = ({ id }) => {
  const { can } = useAuth()
  const canList = can('ranges.all')
  return (
    <AssignList
      action="Rangos del nivel"
      parent="Nivel"
      title="Rangos Asociados"
      confirmRemove={false}
      hint={canList ? undefined : 'Necesitas el permiso de listar rangos para asignar otros: aquí solo ves los que ya tiene.'}
      find={() => LevelsService.find(id)}
      itemKey="level"
      load={canList ? loadRanges : null}
      assignedOf={assignedOf}
      assign={(range) => LevelsService.assignRange(id, range.id)}
      remove={(range) => LevelsService.removeRange(id, range.id)}
      canAssign={can('levels.range.assign')}
      canRemove={can('levels.range.remove')}
    />
  )
}

export default LevelRanges
