import { useRef, useState } from 'react'
import { Pressable, ScrollView, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import Feather from '@expo/vector-icons/Feather'
import { useAuth } from '../../context/AuthContext'
import { useConfirm } from '../../context/ConfirmContext'
import { usePageAction } from '../../context/ChromeContext'
import { useToast } from '../../context/ToastContext'
import { useRouteParams } from '../../navigation/params'
import { shareReportFile } from '../../services/reports.service'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius, NAV_SPACE } from '../../theme/layout'
import Button from '../../components/Button'
import Pagination from '../../components/Pagination'
import Spinner from '../../components/Spinner'
import ReportColumnsSheet from './ReportColumnsSheet'
import ReportContext from './ReportContext'
import ReportFilters from './ReportFilters'
import ReportResults from './ReportResults'
import useReport from './useReport'
import { firstError, isReportAllowed } from './reportUtils'

/**
 * Pantalla de un reporte (la parte de Show.js de la web que aparece al elegir el reporte), en el orden de arriba a
 * abajo: encabezado con acciones, origen de la información, columnas, filtros y resultados.
 * Ejecutar = "Filtrar" de la web; exportar = "Descargar Excel", que comparte el archivo con la hoja del sistema.
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 40 + NAV_SPACE, gap: 14 },
  card: { backgroundColor: t.surface, borderRadius: radius.card, padding: 16, gap: 12, ...cardShadow },
  head: { gap: 4 },
  kicker: { fontFamily: font.interBold, fontSize: 11, letterSpacing: 0.8, color: t.gray500 },
  name: { fontFamily: font.montserratBold, fontSize: 18, color: t.textEmphasis },
  description: { fontFamily: font.inter, fontSize: 13, color: t.gray600 },
  actions: { gap: 10 },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  sectionText: { fontFamily: font.interBold, fontSize: 11, letterSpacing: 0.8, color: t.gray500 },
  badge: { backgroundColor: t.infoSoft, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  badgeText: { fontFamily: font.interBold, fontSize: 11, color: t.navyText },
  configButton: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, borderWidth: 1, borderColor: t.border, backgroundColor: t.tertiaryBg },
  configText: { fontFamily: font.poppinsSemi, fontSize: 13, color: t.navyText },
  disabled: { opacity: 0.4 },
  groupsBox: { borderWidth: 1, borderColor: t.border, borderRadius: 12, overflow: 'hidden' },
  groupRow: { paddingHorizontal: 12, paddingVertical: 10, gap: 4, borderTopWidth: 1, borderTopColor: t.border },
  groupFirst: { borderTopWidth: 0 },
  groupHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  groupName: { fontFamily: font.poppinsSemi, fontSize: 13, color: t.textEmphasis },
  groupFields: { fontFamily: font.inter, fontSize: 12, lineHeight: 18, color: t.gray600 },
  fieldNew: { color: t.successDark, fontFamily: font.interBold },
  note: { fontFamily: font.inter, fontSize: 13, color: t.textMuted },
  error: { fontFamily: font.inter, fontSize: 12, color: t.danger },
  center: { alignItems: 'center', paddingVertical: 48, gap: 10 },
  centerText: { fontFamily: font.montserratBold, fontSize: 11, letterSpacing: 1.5, color: t.gray500 },
  working: { alignItems: 'center', paddingVertical: 36, gap: 10 },
  workingText: { fontFamily: font.inter, fontSize: 13, color: t.textMuted },
})

// Texto de un error del backend (los del servicio traen { error: { message } } o { message })
const messageOf = (error, fallback) => error?.error?.message ?? error?.message ?? fallback

// Al cambiar de reporte la pantalla se monta de nuevo (key): así el estado de filtros y columnas empieza limpio
const ReportScreen = ({ reportId }) => {
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const { permissions } = useAuth()
  const [columnsOpen, setColumnsOpen] = useState(false)
  const [errors, setErrors] = useState(null)
  // Al filtrar se baja hasta los resultados: el indicador "Generando reporte..." queda debajo de los filtros, fuera de vista
  const scrollRef = useRef(null)
  const resultsY = useRef(0)
  const state = useReport(reportId)
  const { report } = state

  usePageAction(report?.name ?? 'Reporte')

  if (state.loading) {
    return (
      <View style={styles.center}>
        <Spinner screen>
          <Text style={styles.centerText}>CARGANDO DATOS...</Text>
        </Spinner>
      </View>
    )
  }

  if (state.loadError || !report) {
    return (
      <View style={styles.center}>
        <Feather name="alert-circle" size={36} color={theme.danger} />
        <Text style={styles.note}>{messageOf(state.loadError, 'No se pudo cargar el reporte.')}</Text>
      </View>
    )
  }

  if (!isReportAllowed(report, permissions)) {
    return (
      <View style={styles.center}>
        <Feather name="lock" size={36} color={theme.gray400} />
        <Text style={styles.note}>No tienes permiso para ver este reporte.</Text>
      </View>
    )
  }

  // Igual que la web: cambiar de reporte pierde los filtros y la información generada, así que se pide confirmación
  const changeReport = async () => {
    const ok = await confirm({
      icon: 'warning',
      title: 'Cambiar Reporte',
      message: 'Al cambiar de reporte, se perderán los filtros y la información actualmente generada.',
      question: 'Si deseas conservar esta información, descarga el Excel antes de continuar. ¿Deseas continuar?',
      confirmText: 'Sí, cambiar',
      cancelText: 'Cancelar',
    })
    if (!ok) {
      toast.info('Acción cancelada')
      return
    }
    router.back()
  }

  // Una petición cancelada (otro Filtrar o salir de la pantalla) devuelve false y no muestra aviso
  const runRequest = async (action, successMessage) => {
    setErrors(null)
    scrollRef.current?.scrollTo({ y: Math.max(resultsY.current - 12, 0), animated: true })
    try {
      const done = await action()
      if (done && successMessage) toast.success(successMessage)
    } catch (error) {
      setErrors(error?.errors ?? null)
      toast.error(error?.errors?.authorization ?? messageOf(error, 'No fue posible generar el reporte'))
    }
  }

  const runGenerate = () => runRequest(state.generate, 'Reporte generado correctamente')

  const runExport = async () => {
    try {
      const file = await state.exportExcel()
      await shareReportFile(file, report.name)
    } catch (error) {
      // El backend explica por qué no se puede descargar (colección obligatoria, demasiadas filas...) en `errors`
      const detail = Object.values(error?.errors ?? {}).flat()[0]
      toast.error(error?.errors?.authorization ?? detail ?? messageOf(error, 'No fue posible generar el Excel'))
    }
  }

  const hasColumns = state.selectedFields.length > 0
  const configBlocked = state.contextRequired
  const activeFilters = state.visibleFilterKeys.filter((key) => {
    const value = state.selectedFilters[key]
    if (Array.isArray(value)) return value.length > 0
    return !!value && typeof value === 'object' && !!(value.from || value.to)
  }).length

  // Columnas que se agregaron después de la última ejecución: se marcan en verde hasta volver a filtrar
  const newLabels = new Set(
    state.dataFields ? state.selectedFields.map((field) => field.label).filter((label) => label && !state.dataFields.includes(label)) : [],
  )

  // Columnas agrupadas por su grupo (Producto, Procesos…): una fila por grupo en vez de una etiqueta por columna
  const columnGroups = []
  state.selectedFields.forEach((field) => {
    const name = field.groupLabel ?? 'Otros'
    const group = columnGroups.find((item) => item.name === name)
    if (group) group.fields.push(field)
    else columnGroups.push({ name, fields: [field] })
  })

  return (
    <>
      <ScrollView ref={scrollRef} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.card}>
          <View style={styles.head}>
            <Text style={styles.kicker}>REPORTE SELECCIONADO</Text>
            <Text style={styles.name}>{report.name}</Text>
            {report.description ? <Text style={styles.description}>{report.description}</Text> : null}
          </View>
          <View style={styles.actions}>
            <Button title="Cambiar reporte" icon="repeat" variant="light" onPress={changeReport} />
            {hasColumns ? (
              <>
                <Button title="Filtrar" icon="filter" variant="save" loading={state.generating} onPress={runGenerate} />
                <Button title={state.exporting ? 'Generando Excel...' : 'Descargar Excel'} icon="download" variant="success" loading={state.exporting} onPress={runExport} />
              </>
            ) : null}
          </View>
        </View>

        {report.settings?.context && state.hierarchy.length > 0 ? (
          <View style={styles.card}>
            <View style={styles.sectionRow}>
              <Text style={styles.sectionText}>ORIGEN DE LA INFORMACIÓN</Text>
              {state.contextSelections[state.contextLevel] ? (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>
                    {state.hierarchy[state.contextLevel]?.label}: {state.contextSelections[state.contextLevel].name}
                  </Text>
                </View>
              ) : null}
            </View>
            {errors?.fields ? <Text style={styles.error}>{firstError(errors.fields)}</Text> : null}
            <ReportContext state={state} />
          </View>
        ) : null}

        <View style={styles.card}>
          <View style={styles.sectionRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <Text style={styles.sectionText}>COLUMNAS DEL REPORTE</Text>
              {hasColumns ? (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>
                    {state.selectedFields.length} {state.selectedFields.length === 1 ? 'columna' : 'columnas'}
                  </Text>
                </View>
              ) : null}
            </View>
            <Pressable
              style={[styles.configButton, configBlocked && styles.disabled]}
              onPress={() => setColumnsOpen(true)}
              disabled={configBlocked}
            >
              <Feather name="settings" size={15} color={theme.navyText} />
              <Text style={styles.configText}>Configurar columnas</Text>
            </Pressable>
          </View>
          {errors?.fields ? <Text style={styles.error}>{firstError(errors.fields)}</Text> : null}
          {configBlocked ? <Text style={styles.note}>Selecciona primero el origen de la información.</Text> : null}
          {hasColumns ? (
            <View style={styles.groupsBox}>
              {columnGroups.map((group, groupIndex) => (
                <View key={group.name} style={[styles.groupRow, groupIndex === 0 && styles.groupFirst]}>
                  <View style={styles.groupHead}>
                    <Text style={styles.groupName}>{group.name}</Text>
                    <View style={styles.badge}>
                      <Text style={styles.badgeText}>{group.fields.length}</Text>
                    </View>
                  </View>
                  <Text style={styles.groupFields}>
                    {group.fields.map((field, index) => (
                      <Text key={field.data_key} style={newLabels.has(field.label) ? styles.fieldNew : null}>
                        {index > 0 ? '  ·  ' : ''}
                        {field.label}
                      </Text>
                    ))}
                  </Text>
                </View>
              ))}
            </View>
          ) : (
            <Text style={styles.note}>No hay columnas configuradas.</Text>
          )}
        </View>

        <View
          style={styles.card}
          onLayout={(event) => {
            const { y, height } = event.nativeEvent.layout
            resultsY.current = y + height
          }}
        >
          <ReportFilters state={state} error={errors?.filters} />
          {activeFilters > 0 ? <Text style={styles.note}>{activeFilters} filtro(s) con valor</Text> : null}
        </View>

        {state.generating ? (
          <View style={styles.working}>
            <Spinner />
            <Text style={styles.workingText}>Generando reporte...</Text>
          </View>
        ) : state.data !== undefined ? (
          <ReportResults
            reportName={report.name}
            rows={state.data}
            fields={state.dataFields ?? []}
            levels={state.dataLevels}
            selectedFields={state.selectedFields}
            unit={report.settings?.service ? 'referencias' : 'registros'}
            pagination={state.pagination}
          />
        ) : null}

        {!state.generating && state.data !== undefined && state.pagination?.total_pages > 1 ? (
          <Pagination
            current={state.pagination.current_page}
            last={state.pagination.total_pages}
            perPage={state.perPage}
            total={state.pagination.total}
            onPage={(page) => page !== state.pagination.current_page && runRequest(() => state.changePage(page))}
            onPerPage={(value) => runRequest(() => state.changePerPage(value))}
          />
        ) : null}
      </ScrollView>

      {columnsOpen ? (
        <ReportColumnsSheet
          availableFields={state.availableFields}
          selectedFields={state.selectedFields}
          onClose={() => setColumnsOpen(false)}
          onSave={(fields) => {
            state.setSelectedFields(fields)
            setColumnsOpen(false)
          }}
        />
      ) : null}
    </>
  )
}

const ReportView = () => {
  const { id } = useRouteParams(['id'])
  return <ReportScreen key={String(id)} reportId={String(id)} />
}

export default ReportView
