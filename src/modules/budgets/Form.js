import { useRef, useState } from 'react'
import FormGate from '../../components/FormGate'
import InfoLine from '../../components/InfoLine'
import SearchSelectField from '../../components/SearchSelectField'
import RecordForm, { FieldHint, FormSection } from '../../components/crud/RecordForm'
import { InputField, SelectField } from '../../components/forms'
import { useAuth } from '../../context/AuthContext'
import useOptions from '../../hooks/useOptions'
import useRecordForm from '../../hooks/useRecordForm'
import BudgetsService from '../../services/budgets.service'
import { EMPLOYEE_LISTS, canAny } from '../../utils/listPermissions'
import { digits, toNumber } from '../../utils/numberText'
import { personName } from '../../utils/personName'
import { COLLECTION_LISTS, branchLabel, searchBranches, searchSellers } from './budget'

/**
 * Crear o editar un presupuesto. Al editar solo se cambia la cantidad: lo demás lo identifica. La marca debe ser una de las
 * que tiene asignadas el vendedor.
 *
 * @param {string|number} [id] - Presupuesto a editar; sin él, crea
 */
const COLLECTIONS = { url: '/collections/all', params: { with_trashed: false, column: 'name', dir: 'asc' }, listKey: 'collections', label: 'name' }
const FIELDS = ['collection_id', 'branch_id', 'employee_id', 'trademark_id', 'quantity']
const activeBranches = searchBranches(false)
const activeSellers = searchSellers(false)

const BudgetFormContent = ({ id }) => {
  const editing = id !== undefined
  const { can } = useAuth()
  const canCollections = canAny(can, COLLECTION_LISTS)
  const canBranches = can('branches.all')
  const canSellers = canAny(can, EMPLOYEE_LISTS)
  const { options: collections } = useOptions(!editing && canCollections ? COLLECTIONS : null)
  const sellers = useRef(new Map())
  const [trademarks, setTrademarks] = useState([])
  const form = useRecordForm({
    action: editing ? 'Editar Presupuesto' : 'Crear Presupuesto',
    message: 'Se guardará la información del presupuesto en el sistema.',
    initial: { collection_id: null, branch_id: null, employee_id: null, trademark_id: null, quantity: '' },
    find: editing ? () => BudgetsService.find(id) : undefined,
    itemKey: 'budget',
    toValues: (budget) => ({ quantity: String(budget.quantity ?? '') }),
    toBody: ({ quantity, ...keys }) => (editing ? { quantity: toNumber(quantity) } : { ...keys, quantity: toNumber(quantity) }),
    submit: (body) => (editing ? BudgetsService.update(id, body) : BudgetsService.store(body)),
    fields: editing ? ['quantity'] : FIELDS,
  })
  const { values, record } = form

  const search = async (text) => {
    const options = await activeSellers(text)
    options.forEach((option) => sellers.current.set(option.value, option.trademarks))
    return options
  }

  const changeSeller = (next) => {
    const own = sellers.current.get(next) ?? []
    setTrademarks(own)
    form.patch({ employee_id: next, trademark_id: own.length === 1 ? own[0].value : null })
  }

  return (
    <RecordForm form={form}>
      <FormSection>
        {editing ? (
          <>
            <InfoLine first icon="calendar" label="Correría" value={record?.collection?.name} />
            <InfoLine icon="map-pin" label="Sucursal" value={record ? branchLabel(record.branch) : null} />
            <InfoLine icon="user" label="Vendedor" value={personName(record?.employee?.person)} />
            <InfoLine icon="tag" label="Marca" value={record?.trademark?.name} />
          </>
        ) : (
          <>
            <SelectField icon="calendar" label="Correría" required options={collections} value={values.collection_id} onChange={(next) => form.set('collection_id', next)} errors={form.errorsOf('collection_id')} placeholder="Seleccione una correría" disabled={!canCollections} />
            {canCollections ? null : <FieldHint>Necesitas el permiso de listar colecciones para elegirla.</FieldHint>}
            <SearchSelectField icon="map-pin" label="Sucursal" required value={values.branch_id} search={activeBranches} onChange={(next) => form.set('branch_id', next)} errors={form.errorsOf('branch_id')} placeholder="Seleccione una sucursal" disabled={!canBranches} />
            {canBranches ? null : <FieldHint>Necesitas el permiso de listar sucursales para elegirla.</FieldHint>}
            <SearchSelectField icon="user" label="Vendedor" required value={values.employee_id} search={search} onChange={changeSeller} errors={form.errorsOf('employee_id')} placeholder="Seleccione un vendedor" disabled={!canSellers} />
            {canSellers ? null : <FieldHint>Necesitas el permiso de listar empleados para elegirlo.</FieldHint>}
            <SelectField
              icon="tag"
              label="Marca"
              required
              options={trademarks}
              value={values.trademark_id}
              onChange={(next) => form.set('trademark_id', next)}
              errors={form.errorsOf('trademark_id')}
              placeholder={values.employee_id ? 'Seleccione una marca' : 'Elige primero el vendedor'}
              disabled={!trademarks.length}
            />
            {values.employee_id && !trademarks.length ? <FieldHint>El vendedor no tiene marcas asignadas.</FieldHint> : null}
          </>
        )}
      </FormSection>
      <FormSection>
        <InputField icon="target" label="Cantidad" required value={values.quantity} onChangeText={(text) => form.set('quantity', digits(text))} errors={form.errorsOf('quantity')} maxLength={7} keyboardType="number-pad" placeholder="Unidades" />
      </FormSection>
    </RecordForm>
  )
}

const BudgetForm = (props) => (
  <FormGate>
    <BudgetFormContent {...props} />
  </FormGate>
)

export default BudgetForm
