import BudgetForm from '../../../modules/budgets/Form'
import { useRouteParams } from '../../../navigation/params'

// Editar presupuesto (/budgets/edit). El id llega por memoria (ver navigation/params.js)
const BudgetFormScreen = () => {
  const { childId } = useRouteParams(['childId'])
  return childId ? <BudgetForm id={childId} /> : null
}

export default BudgetFormScreen
