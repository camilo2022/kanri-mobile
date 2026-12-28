import { FieldHint } from '../../components/crud/RecordForm'
import { SelectField } from '../../components/forms'

/** Bodega de la sede en uso (`warehouses` viene de useWarehouses). */
const WarehouseField = ({ warehouses, ...props }) => (
  <>
    <SelectField icon="archive" label="Bodega" options={warehouses.options} {...props} />
    {warehouses.exact ? null : <FieldHint>Salen todas tus bodegas: elige una de la sede en uso.</FieldHint>}
  </>
)

export default WarehouseField
