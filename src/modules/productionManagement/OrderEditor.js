import { Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius } from '../../theme/layout'
import { FieldLabel, SelectField } from '../../components/forms'
import StatusPill from '../../components/StatusPill'
import PriorityEditor from './PriorityEditor'
import CurveEditor from './CurveEditor'
import ProcessDatesEditor from './ProcessDatesEditor'
import { PLACE, errorLines, fieldErrorsOf, orderStatusTone, placeLabel } from './productionModel'

/**
 * Todos los campos de una orden de producción en tarjetas (lo que la web edita en la fila de la orden y sus modales):
 * estado, lugar de producción y proveedor satélite, prioridad (por criterios o tocando el nivel), tela y color, curva
 * por destino (con constructor) y fechas de programación de los procesos. No guarda ni navega: recibe el formulario y
 * avisa cada cambio; la pantalla pone el pie "Guardar" y el aviso de salida.
 */
const makeStyles = (t) => ({
  card: { backgroundColor: t.surface, borderRadius: radius.card, padding: 16, marginBottom: 14, ...cardShadow },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 },
  cardTitle: { flex: 1, fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 },
  heroIcon: { width: 46, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: t.infoSoft },
  heroTitle: { fontFamily: font.montserratBold, fontSize: 18, color: t.textEmphasis },
  heroPath: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: 2 },
  lockNote: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: t.tertiaryBg, borderRadius: 12, padding: 12, marginBottom: 14 },
  lockText: { flex: 1, fontFamily: font.inter, fontSize: 13, color: t.textMuted },
  errorBox: { backgroundColor: t.dangerSoft, borderRadius: 12, padding: 12, marginBottom: 14, gap: 6 },
  errorTitle: { fontFamily: font.montserratBold, fontSize: 13, color: t.dangerDark },
  errorLine: { fontFamily: font.inter, fontSize: 12, color: t.dangerDark },
  readGroup: { marginBottom: 16 },
  readValue: { fontFamily: font.montserrat, fontSize: 15, color: t.textEmphasis, paddingVertical: 4 },
  hint: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginBottom: 10 },
})

const ReadField = ({ label, value, icon }) => {
  const styles = useStyles(makeStyles)
  return (
    <View style={styles.readGroup}>
      <FieldLabel icon={icon} label={label} />
      <Text style={styles.readValue}>{value || '—'}</Text>
    </View>
  )
}

const Section = ({ icon, title, children }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        <Feather name={icon} size={16} color={theme.navyText} />
        <Text style={styles.cardTitle}>{title}</Text>
      </View>
      {children}
    </View>
  )
}

const PLACE_OPTIONS = [PLACE.BLESS, PLACE.SATELITE].map((value) => ({ label: placeLabel(value), value }))

const OrderEditor = ({
  sheet,
  isNew,
  form,
  levels,
  checks,
  statusOptions,
  supplierOptions,
  fabricOptions,
  colorOptions,
  processRows,
  builder,
  staraProduct,
  error,
  readOnly,
  onField,
  onPlace,
  onToggle,
  onPickLevel,
  onFabric,
  onChangeReference,
  onChangeQuantity,
  onApplyBuilder,
  onAddStara,
  onChangeDate,
}) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const brand = sheet?.product?.trademark
  const subcategory = sheet?.product?.subcategory
  const category = subcategory?.category?.[0]
  const path = [brand?.name, category?.name, subcategory?.name].filter(Boolean).join('  ›  ')
  const errorList = errorLines(error)
  const satellite = form.production_place === PLACE.SATELITE
  const fabricLabelText = fabricOptions.find((item) => item.value === form.fabric_id)?.label
  const colorLabelText = colorOptions.find((item) => item.value === form.color_id)?.label

  return (
    <>
      <View style={styles.card}>
        <View style={styles.hero}>
          <View style={styles.heroIcon}>
            <Feather name={isNew ? 'plus-square' : 'layers'} size={22} color={theme.navyText} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroTitle} numberOfLines={1}>
              {isNew ? 'Nueva orden · ' : ''}Lote {form.cut ?? '—'}
            </Text>
            <Text style={styles.heroPath} numberOfLines={2}>
              {[sheet?.product?.code, path].filter(Boolean).join('  ·  ')}
            </Text>
          </View>
          <StatusPill label={form.status ?? '—'} tone={orderStatusTone(form.status)} />
        </View>

        {readOnly ? (
          <View style={styles.lockNote}>
            <Feather name="lock" size={16} color={theme.gray500} />
            <Text style={styles.lockText}>No tienes permiso para guardar órdenes: solo puedes consultarla.</Text>
          </View>
        ) : null}

        {errorList.length > 0 ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorTitle}>Corrige estos errores para guardar</Text>
            {errorList.map((item, index) => (
              <Text key={index} style={styles.errorLine}>
                • {item.label}: {item.message}
              </Text>
            ))}
          </View>
        ) : null}

        {fieldErrorsOf(error, 'cut').length > 0 ? <ReadField icon="hash" label="Lote" value={`${form.cut ?? '—'} · ${fieldErrorsOf(error, 'cut').join(' ')}`} /> : null}

        {readOnly ? (
          <ReadField icon="flag" label="Estado" value={form.status} />
        ) : (
          <SelectField icon="flag" label="Estado" required value={form.status} onChange={(value) => onField('status', value)} options={statusOptions} errors={fieldErrorsOf(error, 'status')} />
        )}

        {readOnly ? (
          <ReadField icon="map-pin" label="Lugar de producción" value={placeLabel(form.production_place)} />
        ) : (
          <SelectField icon="map-pin" label="Lugar de producción" required value={form.production_place} onChange={onPlace} options={PLACE_OPTIONS} errors={fieldErrorsOf(error, 'production_place')} />
        )}

        {satellite ? (
          readOnly ? (
            <ReadField icon="truck" label="Proveedor satélite" value={supplierOptions.find((item) => item.value === form.supplier_id)?.label} />
          ) : (
            <SelectField
              icon="truck"
              label="Proveedor satélite"
              required
              value={form.supplier_id}
              onChange={(value) => onField('supplier_id', value)}
              options={supplierOptions}
              placeholder={supplierOptions.length ? 'Seleccione...' : 'Sin proveedores de producción'}
              errors={fieldErrorsOf(error, 'supplier_id')}
            />
          )
        ) : null}
      </View>

      <PriorityEditor
        checks={checks}
        selected={form.checks}
        level={Number(form.priority) || 0}
        levels={levels}
        errors={fieldErrorsOf(error, 'priority')}
        readOnly={readOnly}
        onToggle={onToggle}
        onPickLevel={onPickLevel}
      />

      <Section icon="package" title="Tela y color">
        {readOnly ? (
          <>
            <ReadField icon="package" label="Tela" value={fabricLabelText} />
            <ReadField icon="droplet" label="Color" value={colorLabelText} />
          </>
        ) : (
          <>
            <SelectField icon="package" label="Tela" required value={form.fabric_id} onChange={onFabric} options={fabricOptions} placeholder="Seleccione tela..." errors={fieldErrorsOf(error, 'fabric_id')} />
            <SelectField
              icon="droplet"
              label="Color"
              required
              value={form.color_id}
              onChange={(value) => onField('color_id', value)}
              options={colorOptions}
              placeholder={form.fabric_id ? 'Seleccione color...' : 'Elige primero la tela'}
              errors={fieldErrorsOf(error, 'color_id')}
            />
          </>
        )}
      </Section>

      <Section icon="grid" title="Curva por destino">
        {builder && !readOnly ? (
          <Text style={styles.hint}>Esta ficha tiene constructor de curva: escribe el total de un destino y toca «Repartir» para llenar las tallas.</Text>
        ) : null}
        <CurveEditor
          sheet={sheet}
          sizes={brand?.sizes ?? []}
          curve={form.curve}
          builder={builder}
          staraProduct={staraProduct}
          error={error}
          readOnly={readOnly}
          onChangeReference={onChangeReference}
          onChangeQuantity={onChangeQuantity}
          onApplyBuilder={onApplyBuilder}
          onAddStara={onAddStara}
        />
      </Section>

      <Section icon="calendar" title="Programación de procesos">
        {processRows.length === 0 ? <Text style={styles.hint}>No hay procesos de orden de producción configurados.</Text> : null}
        <ProcessDatesEditor rows={processRows} place={form.production_place} error={error} readOnly={readOnly} onChangeDate={onChangeDate} />
      </Section>
    </>
  )
}

export default OrderEditor
