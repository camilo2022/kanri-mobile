import RecordCrudList from '../../components/crud/RecordCrudList'
import BudgetsService from '../../services/budgets.service'
import { personName } from '../../utils/personName'
import { branchLabel } from './budget'

/** Presupuestos: unidades por correría, sucursal, vendedor y marca. */
const SORTS = [
  { column: 'id', label: 'ID' },
  { column: 'quantity', label: 'Cantidad' },
  { column: 'created_at', label: 'Fecha de creación' },
]

const BudgetsList = () => (
  <RecordCrudList
    service={BudgetsService}
    listKey="budgets"
    api="/budgets"
    basePath="/budgets"
    perm="budgets."
    title="Presupuestos"
    singular="Presupuesto"
    icon="target"
    sorts={SORTS}
    nameOf={(budget) => branchLabel(budget.branch)}
    detail={(budget) => personName(budget.employee?.person)}
    tags={(budget) => [
      { label: 'Cantidad', value: Number(budget.quantity).toLocaleString('es-CO') },
      { label: 'Correría', value: budget.collection?.name },
      { label: 'Marca', value: budget.trademark?.name },
    ]}
  />
)

export default BudgetsList
