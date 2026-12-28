import RecordCrudList from '../../components/crud/RecordCrudList'
import RangesService from '../../services/ranges.service'

/** Rangos de las sucursales (Ranges.js de la web): cada uno llega hasta un porcentaje acumulado de las unidades. */
const SORTS = [
  { column: 'id', label: 'ID' },
  { column: 'name', label: 'Nombre' },
  { column: 'description', label: 'Descripción' },
]

const RangesList = () => (
  <RecordCrudList
    service={RangesService}
    listKey="ranges"
    api="/rankings/ranges"
    basePath="/ranges"
    perm="ranges."
    title="Rangos"
    singular="Rango"
    icon="bar-chart-2"
    sorts={SORTS}
    detail={(range) => range.description}
    tags={(range) => [
      { label: 'Código', value: range.settings?.code },
      { label: 'Hasta', value: range.settings?.max_percent === undefined ? null : `${range.settings.max_percent} %` },
      { label: 'Niveles', value: range.levels?.map((level) => level.name).join(', ') },
    ]}
  />
)

export default RangesList
