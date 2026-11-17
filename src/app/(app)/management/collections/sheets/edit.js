import { useEffect, useMemo, useRef, useState } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native'
import Spinner from '../../../../../components/Spinner'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useRouter } from 'expo-router'
import { useAuth } from '../../../../../context/AuthContext'
import { useConfirm } from '../../../../../context/ConfirmContext'
import { useToast } from '../../../../../context/ToastContext'
import { usePageAction } from '../../../../../context/ChromeContext'
import { useStyles } from '../../../../../theme/ThemeContext'
import { font } from '../../../../../theme/fonts'
import Button from '../../../../../components/Button'
import CollectionManagementService from '../../../../../services/collectionManagement.service'
import useCollectionManagement from '../../../../../modules/collectionManagement/useCollectionManagement'
import SheetEditor from '../../../../../modules/collectionManagement/SheetEditor'
import { buildPayload, createSheet, isLocked, isNewSheet } from '../../../../../modules/collectionManagement/sheetModel'
import { useRouteParams } from '../../../../../navigation/params'
import { NAV_SPACE } from '../../../../../theme/layout'

/**
 * Gestión de Colecciones, paso 3 (/management/collections/sheets/edit): editor de una ficha técnica (una fila de la
 * tabla de la web) en pantalla completa. `sheetId` = "new" crea una ficha en la marca/categoría/subcategoría que
 * llegan por memoria (ver navigation/params.js); un id "temp-..." es una ficha nueva que quedó pendiente.
 *
 * Igual que en la tabla web, lo que se cambia queda pendiente en la colección aunque se salga de la pantalla: se puede
 * guardar aquí ("Guardar ficha", POST /management/collections/save) o junto con las demás desde "Guardar cambios" de la
 * colección. "Descartar" vuelve a la versión guardada y, en una ficha nueva, "Eliminar fila" la quita.
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 130 + NAV_SPACE },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: t.surface, borderTopWidth: 1, borderTopColor: t.border, paddingHorizontal: 12, paddingTop: 12 },
  footerRow: { flexDirection: 'row', gap: 10 },
  center: { alignItems: 'center', paddingVertical: 48, gap: 12 },
  centerText: { fontFamily: font.montserratBold, fontSize: 12, letterSpacing: 1.5, color: t.gray500 },
})

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

const SheetScreen = () => {
  const { id, sheetId, brand, brandName, category, categoryName, subcategory, subcategoryName } = useRouteParams(['id', 'sheetId'])
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const insets = useSafeAreaInsets()
  const styles = useStyles(makeStyles)
  const { can } = useAuth()
  const canSave = can('management.collections.save')
  const manager = useCollectionManagement()
  const { catalogs, collection } = manager

  const ready = !!catalogs && !!collection && String(collection.id) === String(id)

  // Ficha nueva: se arma una sola vez cuando hay datos (su id temporal no debe cambiar mientras se edita)
  const fresh = useMemo(
    () =>
      ready && sheetId === 'new'
        ? createSheet({
            collection,
            trademark: { id: Number(brand), name: brandName },
            subcategory: { id: Number(subcategory), name: subcategoryName, category: [{ id: Number(category), name: categoryName }] },
            processes: catalogs.processes,
          })
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ready, sheetId],
  )
  const key = sheetId === 'new' ? fresh?.id : sheetId
  const saved = ready && key ? manager.getSheet(key) : null
  const stored = ready && key ? manager.getDraft(key) : null
  // Versión guardada en el backend (null si la ficha es nueva)
  const original = saved ?? fresh

  const [draft, setDraft] = useState(null)
  const [localError, setLocalError] = useState(null)
  const [saving, setSaving] = useState(false)
  // true tras guardar o eliminar: la pantalla se está cerrando y ya no hay nada pendiente
  const doneRef = useRef(false)

  const sheet = draft ?? stored ?? original
  const isNew = isNewSheet(sheet)
  const error = localError ?? (key ? manager.errors[key] : null) ?? null
  // Ficha que no está en la colección ni pendiente: se avisa y se vuelve
  const missing = ready && sheetId !== 'new' && !saved && !stored

  const locked = original ? isLocked(original) : false
  const readOnly = !canSave || locked
  // Pendiente = distinta de la guardada (en una nueva: distinta de la recién creada, o ya dejada en la colección)
  const pending = !!sheet && (isNew ? !!stored || (draft !== null && !same(draft, original)) : !same(sheet, original))

  usePageAction(sheetId === 'new' ? 'Nueva ficha técnica' : readOnly ? 'Consultar ficha técnica' : 'Editar ficha técnica')

  // Si se llega directo (sin pasar por la colección), se carga lo necesario
  useEffect(() => {
    if (ready) return
    Promise.all([manager.loadCatalogs(), manager.loadCollection(id)]).catch((failure) => {
      toast.error(failure?.error?.message ?? failure?.message ?? 'No se pudo cargar la colección')
      router.back()
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  useEffect(() => {
    if (!missing || doneRef.current) return
    toast.error('La ficha técnica no está en esta colección')
    router.back()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [missing])

  // Cada cambio queda pendiente en la colección (como las celdas modificadas de la tabla web)
  useEffect(() => {
    if (draft === null || !key) return
    if (!isNewSheet(draft) && same(draft, original)) manager.discardDraft(key)
    else if (!(isNewSheet(draft) && !stored && same(draft, original))) manager.setDraft(key, draft)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft])

  // Al salir con cambios sin guardar se recuerda que quedaron pendientes en la colección
  const pendingRef = useRef(false)
  useEffect(() => {
    pendingRef.current = pending && !saving && !doneRef.current
  })
  useEffect(
    () => () => {
      if (pendingRef.current) toast.warning('Los cambios quedaron pendientes. Guárdalos desde la colección.')
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )

  const save = async () => {
    const ok = await confirm({
      icon: 'question',
      title: isNew ? 'Crear ficha técnica' : 'Guardar ficha técnica',
      message: isNew ? 'Se guardará la nueva ficha técnica en la colección.' : 'Se guardarán los cambios de esta ficha técnica.',
      question: '¿Deseas continuar?',
      confirmText: 'Sí, guardar',
      cancelText: 'Cancelar',
    })
    if (!ok) {
      toast.error('Acción cancelada')
      return
    }
    setSaving(true)
    const result = await CollectionManagementService.save(buildPayload(sheet))
    if (result.success && result.data?.technical_sheet) {
      doneRef.current = true
      pendingRef.current = false
      manager.upsertSheet(result.data.technical_sheet, key)
      setLocalError(null)
      toast.success(isNew ? 'Ficha técnica creada' : 'Ficha técnica guardada')
      router.back()
      return
    }
    setSaving(false)
    setLocalError(result.error ?? {})
    // La fila nueva que falló queda pendiente en la colección (como la fila temporal de la web)
    if (isNew) manager.setDraft(key, sheet)
    manager.setSheetError(key, result.error ?? {})
    if (result.error?.errors) {
      toast.error(result.error.message ?? 'Error de validación. Revisa los campos marcados.')
    } else {
      toast.error(result.error?.error?.message ?? result.error?.message ?? 'No se pudo guardar la ficha técnica')
    }
  }

  // "Eliminar" de la web (solo filas nuevas) o descartar los cambios pendientes de una ficha guardada
  const discard = async () => {
    const ok = await confirm({
      icon: 'warning',
      title: isNew ? 'Eliminar fila' : 'Descartar cambios',
      message: isNew ? 'Se eliminará la fila. La información ingresada será eliminada.' : 'La ficha volverá a la última versión guardada.',
      question: '¿Deseas continuar?',
      confirmText: isNew ? 'Sí, eliminar' : 'Sí, descartar',
      cancelText: 'Cancelar',
      danger: true,
    })
    if (!ok) {
      toast.error('Acción cancelada')
      return
    }
    pendingRef.current = false
    if (isNew) doneRef.current = true
    manager.discardDraft(key)
    setLocalError(null)
    if (isNew) {
      toast.success('Fila eliminada correctamente')
      router.back()
      return
    }
    setDraft(null)
    toast.success('Cambios descartados')
  }

  if (!ready || !sheet) {
    return (
      <View style={[styles.center, { flex: 1, justifyContent: 'center' }]}>
        <Spinner screen>
          <Text style={styles.centerText}>CARGANDO DATOS...</Text>
        </Spinner>
      </View>
    )
  }

  // Una ficha aprobada o cancelada solo admite "Reasignar" (como en la web); el pie aparece si hay algo que guardar
  const showFooter = canSave && (!readOnly || pending)

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={[styles.scroll, !showFooter && { paddingBottom: 40 + NAV_SPACE }]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <SheetEditor
          sheet={sheet}
          original={original}
          error={error}
          catalogs={catalogs}
          readOnly={readOnly}
          canReassign={canSave}
          unsaved={pending}
          onChange={(updater) => setDraft((current) => updater(current ?? stored ?? original))}
        />
      </ScrollView>
      {showFooter ? (
        <View style={[styles.footer, { paddingBottom: insets.bottom + NAV_SPACE + 12 }]}>
          <View style={styles.footerRow}>
            {pending || isNew ? (
              <Button
                variant="outline-danger"
                icon={isNew ? 'trash-2' : 'rotate-ccw'}
                title={isNew ? 'Eliminar fila' : 'Descartar'}
                onPress={discard}
                disabled={saving}
                style={{ flex: 1 }}
              />
            ) : null}
            <Button
              variant="success"
              icon="save"
              title={isNew ? 'Guardar ficha' : 'Guardar cambios'}
              loading={saving}
              onPress={save}
              style={{ flex: 1.4 }}
            />
          </View>
        </View>
      ) : null}
    </KeyboardAvoidingView>
  )
}

export default SheetScreen
