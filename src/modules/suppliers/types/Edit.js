import { useEffect, useState } from 'react'
import { Text, View } from 'react-native'
import Spinner from '../../../components/Spinner'
import { useRouter } from 'expo-router'
import { useConfirm } from '../../../context/ConfirmContext'
import { useToast } from '../../../context/ToastContext'
import { usePageAction } from '../../../context/ChromeContext'
import SupplierTypesService from '../../../services/supplier_types.service'
import { useStyles } from '../../../theme/ThemeContext'
import { font } from '../../../theme/fonts'
import Button from '../../../components/Button'
import { InputField, SelectField, SwitchField } from '../../../components/forms'
import PageCard from '../../../components/PageCard'
import { NAV_SPACE } from '../../../theme/layout'
import FormScreen, { FormFooter, FormScroll } from '../../../components/FormScreen'
import { useDirty } from '../../../hooks/useDiscardGuard'
import { requiredErrors } from '../../../utils/required'
import { isNoChanges, NO_CHANGES_MESSAGE, noChangesMessage } from '../../../utils/changedFields'

/**
 * Editar un tipo de proveedor (SupplierTypes > Edit.js de la web). Los interruptores de
 * `settings` deciden qué datos pide luego el formulario de cada proveedor: persona y/o cuenta bancaria. Si el tipo
 * pertenece a la orden de producción hay que elegir el apartado (hoy solo existe "production"); solo puede haber un
 * tipo por apartado.
 *
 * @param {string|number} id - Tipo de proveedor a editar
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 130 + NAV_SPACE },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: t.surface, borderTopWidth: 1, borderTopColor: t.border, paddingHorizontal: 12, paddingTop: 12 },
  loading: { alignItems: 'center', paddingVertical: 48, gap: 12 },
  loadingText: { fontFamily: font.montserratBold, fontSize: 12, letterSpacing: 1.5, color: t.gray500 },
  hint: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: -10, marginBottom: 14 },
  intro: { fontFamily: font.inter, fontSize: 13, color: t.textMuted, marginBottom: 14 },
})

const PARAGRAPHS = [{ label: 'LUGAR DE PRODUCCIÓN', value: 'production' }]

const EMPTY = {
  name: '',
  description: '',
  has_person: false,
  has_account_bank: false,
  in_production_order: false,
  paragraph: '',
}

const SupplierTypeEdit = ({ id }) => {
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const styles = useStyles(makeStyles)
  const [values, setValues] = useState(EMPTY)
  const [errors, setErrors] = useState({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  // Salir con datos sin guardar pide confirmación (flecha, Atrás de Android y menú inferior)
  const dirty = useDirty(values, !loading)

  usePageAction('Editar Tipo de Proveedor')

  useEffect(() => {
    let active = true
    SupplierTypesService.find(id)
      .then((response) => {
        if (!active) return
        const record = response.data?.supplier_type ?? {}
        setValues({
          name: record.name ?? '',
          description: record.description ?? '',
          has_person: !!record.settings?.has_person,
          has_account_bank: !!record.settings?.has_account_bank,
          in_production_order: !!record.settings?.in_production_order,
          paragraph: record.settings?.paragraph || '',
        })
      })
      .catch((error) => {
        toast.error(error?.error?.message ?? 'No se pudo cargar el tipo de proveedor')
        router.back()
      })
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  const set = (key, value) => {
    setValues((current) => {
      const next = { ...current, [key]: value }
      // Igual que la web: al cambiar si pertenece a la orden de producción se borra el apartado elegido
      if (key === 'in_production_order') next.paragraph = ''
      return next
    })
    setErrors((current) => ({
      ...current,
      [key === 'name' || key === 'description' ? key : `settings.${key}`]: undefined,
      // El backend reporta el apartado repetido como `paragraph` (sin prefijo)
      ...(key === 'paragraph' || key === 'in_production_order' ? { paragraph: undefined } : {}),
    }))
  }

  const save = async () => {
    if (saving) return
    // Obligatorios antes de confirmar (el apartado solo si pertenece a la orden de producción)
    const missing = requiredErrors(values, ['name', 'description', ...(values.in_production_order ? ['paragraph'] : [])])
    if (missing.paragraph) {
      missing['settings.paragraph'] = missing.paragraph
      delete missing.paragraph
    }
    if (Object.keys(missing).length) {
      setErrors((current) => ({ ...current, ...missing }))
      toast.error('Completa los campos obligatorios.')
      return
    }
    if (!dirty) {
      toast.info(NO_CHANGES_MESSAGE)
      return
    }
    const ok = await confirm({
      icon: 'question',
      title: 'Editar Tipo de Proveedor',
      message: 'Se guardará la nueva información del tipo de proveedor en el sistema.',
      question: '¿Deseas continuar?',
      confirmText: 'Sí, actualizar',
      cancelText: 'Cancelar',
    })
    if (!ok) {
      toast.info('Acción cancelada')
      return
    }
    setSaving(true)
    try {
      const payload = {
        name: values.name,
        description: values.description,
        settings: {
          has_person: values.has_person,
          has_account_bank: values.has_account_bank,
          in_production_order: values.in_production_order,
        },
      }
      // El apartado solo viaja si pertenece a la orden de producción: con el switch apagado el backend rechazaba el
      // apartado vacío ('in:production' sin nullable) con un error de un campo oculto ("Error de validación." sin marca)
      if (values.in_production_order) payload.settings.paragraph = values.paragraph
      const response = await SupplierTypesService.update(id, payload)
      toast.success(response.message ?? 'Guardado')
      router.back()
    } catch (error) {
      setSaving(false)
      // «Sin cambios» (llave fields) es un aviso, no un error
      if (isNoChanges(error)) {
        toast.info(noChangesMessage(error))
        return
      }
      if (error.errors) {
        setErrors(error.errors)
        // Un error de un campo que no está a la vista se muestra en el aviso (nunca "Error de validación." a secas)
        const hidden = !values.in_production_order ? [].concat(error.errors['settings.paragraph'] ?? [])[0] : null
        toast.error(hidden ?? error.message ?? 'Error de validación.')
      } else {
        toast.error(error?.error?.message ?? 'No se pudo guardar')
      }
    }
  }

  return (
    <FormScreen dirty={dirty && !saving}>
      <FormScroll contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {loading ? (
          <View style={styles.loading}>
            <Spinner screen>
              <Text style={styles.loadingText}>CARGANDO DATOS...</Text>
            </Spinner>
          </View>
        ) : (
          <>
            <PageCard title="Datos">
              <InputField
                icon="type"
                label="Nombre"
                required
                upper
                value={values.name}
                onChangeText={(text) => set('name', text)}
                errors={errors.name}
                placeholder="Nombre"
                maxLength={50}
              />
              <Text style={styles.hint}>Entre 4 y 50 caracteres. Se guarda en mayúsculas.</Text>
              <InputField
                icon="align-left"
                label="Descripción"
                required
                upper
                value={values.description}
                onChangeText={(text) => set('description', text)}
                errors={errors.description}
                placeholder="Descripción"
                multiline
                maxLength={255}
              />
            </PageCard>

            <PageCard title="Configuración">
              <Text style={styles.intro}>Define qué información se pedirá al registrar un proveedor de este tipo.</Text>
              <SwitchField
                icon="user"
                label="¿Solicita datos de persona?"
                value={values.has_person}
                onValueChange={(next) => set('has_person', next)}
                errors={errors['settings.has_person']}
              />
              <Text style={styles.hint}>Documento, nombres, contacto y fecha de nacimiento del proveedor.</Text>
              <SwitchField
                icon="credit-card"
                label="¿Solicita datos de cuenta bancaria?"
                value={values.has_account_bank}
                onValueChange={(next) => set('has_account_bank', next)}
                errors={errors['settings.has_account_bank']}
              />
              <Text style={styles.hint}>Banco, tipo y número de cuenta, y el certificado bancario en PDF.</Text>
              <SwitchField
                icon="clipboard"
                label="¿Pertenece a la orden de producción?"
                value={values.in_production_order}
                onValueChange={(next) => set('in_production_order', next)}
                errors={errors['settings.in_production_order']}
              />
              {values.in_production_order ? (
                <>
                  <SelectField
                    icon="list"
                    label="¿A qué apartado pertenece?"
                    required
                    options={PARAGRAPHS}
                    value={values.paragraph}
                    onChange={(next) => set('paragraph', next)}
                    errors={errors['settings.paragraph'] ?? errors.paragraph}
                    placeholder="Seleccione una opción"
                  />
                  <Text style={styles.hint}>Solo puede existir un tipo de proveedor por apartado.</Text>
                </>
              ) : null}
            </PageCard>
          </>
        )}
      </FormScroll>
      {loading ? null : (
        <FormFooter style={styles.footer}>
          <Button variant="save" icon="save" title="Guardar" loading={saving} onPress={save} />
        </FormFooter>
      )}
    </FormScreen>
  )
}

export default SupplierTypeEdit
