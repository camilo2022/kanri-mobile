import { useMemo, useState } from 'react'
import { PanResponder, Pressable, Text, TextInput, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { radius } from '../../theme/layout'
import Appear from '../Appear'
import CalendarSheet from '../CalendarSheet'
import PressableScale from '../PressableScale'

/**
 * Tarjeta de preguntas con opciones (AssistantQuestionCard de la web, guía del chat sección 15): una pregunta a la vez,
 * opciones como filas con la letra A, B, C… (o casilla si se pueden marcar varias), «Otra respuesta» para escribir y
 * «Elegir fecha» con el calendario de la app. Al terminar arma la pregunta con la plantilla del flujo y entrega
 * `onSubmit({ question, context, summary, answers })`; los datos ocultos (`context`) nunca se muestran. En el teléfono, además,
 * deslizar el dedo a izquierda o derecha cambia de pregunta. La X de arriba cancela (descarta) la tarjeta.
 */
const PAGE_SIZE = 9
const SEARCH_FROM = 18
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
const SWIPE = 40

const longDate = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' })

const shortDate = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' })

// La fecha elegida en el calendario como AAAA-MM-DD en hora local (toISOString la correría a UTC)
const toIso = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

const matches = (choice, value) => (Array.isArray(choice) ? choice.includes(value) : choice === value)

const optionsOf = (step, choices) => (step.depends_on ? step.options.filter((option) => option.process === '*' || matches(choices[step.depends_on], option.process)) : step.options)

const isVisible = (step, choices) => !step.visible_if || matches(choices[step.visible_if.key], step.visible_if.value)

const pickedOf = (step, choices) => step.options?.filter((item) => matches(choices[step.key], item.value)) ?? []

const defaultOf = (step) => (step.multiple && step.default && !Array.isArray(step.default) ? [step.default] : step.default)

const initialChoices = (steps) => {
  const choices = {}
  steps.forEach((step) => {
    if (step.default) choices[step.key] = defaultOf(step)
    else if (step.required && step.options?.length === 1) choices[step.key] = step.multiple ? [step.options[0].value] : step.options[0].value
  })
  return choices
}

// Los pasos que se muestran: los visibles, menos el de proceso cuando la persona tiene uno solo (se marca solo)
const visibleOf = (steps, choices) => steps.filter((step) => isVisible(step, choices) && !(step.required && step.options?.length === 1 && !step.depends_on))

const questionOf = (step, steps, choices) =>
  (step.question ?? step.label ?? '').replace('{proceso}', steps.find((item) => item.key === 'proceso')?.options.find((option) => option.value === choices.proceso)?.label ?? '')

/** La primera pregunta que verá la persona (para leerla en voz alta al abrir la tarjeta). */
export const firstQuestionOf = (flow) => {
  const steps = flow?.steps ?? []
  const choices = initialChoices(steps)
  const step = visibleOf(steps, choices)[0]
  return step ? questionOf(step, steps, choices) : ''
}

const makeStyles = (t) => ({
  card: { padding: 14, paddingTop: 12, borderRadius: radius.card, borderWidth: 1, borderColor: t.border, backgroundColor: t.surface, shadowColor: t.shadowColor, shadowOpacity: 0.06, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 1 },
  close: { position: 'absolute', top: 4, right: 4, width: 40, height: 40, alignItems: 'center', justifyContent: 'center', zIndex: 2 },
  body: { minHeight: 300 },
  head: { paddingRight: 32, marginBottom: 10, gap: 3 },
  context: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  question: { fontFamily: font.interBold, fontSize: 15, lineHeight: 21, color: t.textEmphasis },
  hint: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 40, paddingHorizontal: 10, marginBottom: 6, borderRadius: radius.sm, borderWidth: 1, borderColor: t.border, backgroundColor: t.surfaceAlt },
  searchInput: { flex: 1, fontFamily: font.inter, fontSize: 13.5, color: t.text, paddingVertical: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, paddingVertical: 7, paddingHorizontal: 6, borderRadius: radius.sm },
  rowPressed: { backgroundColor: t.tertiaryBg },
  letter: { width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: t.border, backgroundColor: t.tertiaryBg },
  letterOn: { backgroundColor: t.tints.navy.bg, borderColor: t.tints.navy.bg },
  letterText: { fontFamily: font.interSemi, fontSize: 12.5, color: t.textMuted },
  letterTextOn: { color: t.navyText },
  check: { width: 18, height: 18, marginHorizontal: 5, borderRadius: 5, borderWidth: 1.5, borderColor: t.borderStrong, alignItems: 'center', justifyContent: 'center' },
  checkOn: { backgroundColor: t.navyText, borderColor: t.navyText },
  text: { flex: 1 },
  labelLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 6 },
  label: { fontFamily: font.inter, fontSize: 14, color: t.text },
  labelOn: { fontFamily: font.interBold },
  labelOther: { color: t.textMuted },
  recommended: { fontFamily: font.inter, fontSize: 11.5, color: t.textMuted },
  desc: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: 1 },
  empty: { fontFamily: font.inter, fontSize: 13, color: t.textMuted, paddingVertical: 10, textAlign: 'center' },
  pages: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 4 },
  pagesText: { fontFamily: font.inter, fontSize: 12.5, color: t.textMuted },
  arrow: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  arrowOff: { opacity: 0.35 },
  field: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, paddingVertical: 4, paddingHorizontal: 6 },
  input: { flex: 1, height: 40, paddingHorizontal: 10, borderRadius: radius.sm, borderWidth: 1, borderColor: t.focus, backgroundColor: t.surface, fontFamily: font.inter, fontSize: 14, color: t.text },
  inputInvalid: { borderColor: t.danger },
  dateField: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, height: 40, paddingHorizontal: 10, borderRadius: radius.sm, borderWidth: 1, borderColor: t.focus, backgroundColor: t.surface },
  dateText: { flex: 1, fontFamily: font.inter, fontSize: 14, color: t.text },
  datePlaceholder: { color: t.gray400 },
  error: { fontFamily: font.inter, fontSize: 12, color: t.danger, marginLeft: 44, marginTop: 2 },
  foot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: t.border },
  nav: { flexDirection: 'row', alignItems: 'center' },
  navText: { fontFamily: font.inter, fontSize: 12.5, color: t.textMuted },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1, justifyContent: 'flex-end', flexWrap: 'wrap' },
  count: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  skip: { minHeight: 40, paddingHorizontal: 10, justifyContent: 'center' },
  skipText: { fontFamily: font.poppinsSemi, fontSize: 13, color: t.textMuted },
  next: { minHeight: 40, paddingHorizontal: 16, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', backgroundColor: t.navy },
  nextText: { fontFamily: font.poppinsSemi, fontSize: 13, color: t.onBrand },
  off: { opacity: 0.45 },
  done: { padding: 12, gap: 6, borderRadius: radius.card, borderWidth: 1, borderColor: t.border, backgroundColor: t.tertiaryBg },
  summary: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  summaryText: { flex: 1, fontFamily: font.inter, fontSize: 13, color: t.text },
  discarded: { fontFamily: font.inter, fontSize: 13, color: t.textMuted },
})

const QuestionCard = ({ message, disabled, onSubmit, onDiscard }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const { flow, state, summary } = message
  const steps = flow.steps
  const [choices, setChoices] = useState(() => initialChoices(steps))
  const [others, setOthers] = useState({})
  const [customDate, setCustomDate] = useState('')
  const [index, setIndex] = useState(0)
  const [page, setPage] = useState(0)
  const [search, setSearch] = useState('')
  const [tried, setTried] = useState(false)
  const [editing, setEditing] = useState(null)
  const [calendar, setCalendar] = useState(false)

  const visible = useMemo(() => visibleOf(steps, choices), [steps, choices])
  const position = Math.min(index, visible.length - 1)
  const step = visible[position]
  const last = position === visible.length - 1

  const answered = (item) => {
    const free = (others[item.key] ?? '').trim()
    if (item.type === 'text') return new RegExp(item.pattern).test(free)
    if (free) return true
    const picked = pickedOf(item, choices)
    if (!picked.length) return false
    return picked.some((option) => option.custom) ? !!customDate : true
  }
  const stepAnswered = state === 'active' && step ? answered(step) : false

  const goTo = (target) => {
    setTried(false)
    setPage(0)
    setSearch('')
    setEditing(null)
    setIndex(Math.max(0, Math.min(target, visible.length - 1)))
  }

  // Deslizar el dedo cambia de pregunta: a la izquierda la siguiente (solo si esta ya está respondida), a la derecha la
  // anterior. Solo se toma el gesto si es claramente horizontal, para no robar el scroll vertical del chat.
  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_event, gesture) => Math.abs(gesture.dx) > 16 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.5,
        onPanResponderTerminationRequest: () => true,
        onPanResponderRelease: (_event, gesture) => {
          if (state !== 'active') return
          const target = gesture.dx < -SWIPE && stepAnswered && !last ? position + 1 : gesture.dx > SWIPE && position > 0 ? position - 1 : null
          if (target === null) return
          setTried(false)
          setPage(0)
          setSearch('')
          setEditing(null)
          setIndex(target)
        },
      }),
    [state, stepAnswered, last, position],
  )

  if (state === 'answered') {
    return (
      <View style={styles.done}>
        {(summary ?? []).map((item) => (
          <View key={item.label} style={styles.summary}>
            <Feather name="check" size={14} color={theme.navyText} style={{ marginTop: 2 }} />
            {/* Sin valor (aclaración recargada del historial) se muestra solo la pregunta */}
            <Text style={styles.summaryText}>
              {item.value ? (
                <>
                  {item.label}: <Text style={{ fontFamily: font.interBold }}>{item.value}</Text>
                </>
              ) : (
                item.label
              )}
            </Text>
          </View>
        ))}
      </View>
    )
  }

  if (state === 'discarded' || !step) {
    return (
      <View style={styles.done}>
        <Text style={styles.discarded}>Preguntas sin responder</Text>
      </View>
    )
  }

  const other = (others[step.key] ?? '').trim()
  const patternOk = step.type !== 'text' || new RegExp(step.pattern).test(other)
  const canSkip = visible.every((item) => answered(item) || (item.default && !item.required))
  const allAnswered = visible.every(answered)

  const build = (usingDefaults) => {
    const final = usingDefaults ? { ...choices } : choices
    if (usingDefaults) {
      visible.forEach((item) => {
        if (!answered(item) && item.default) final[item.key] = defaultOf(item)
      })
    }
    const variant = flow.variants?.find((item) => !matches(final[item.if.key], item.if.not))
    const template = variant ? variant.template : flow.template
    const chosen = (item) => item.options?.filter((entry) => matches(final[item.key], entry.value)) ?? []
    const view = (item) => {
      const free = (others[item.key] ?? '').trim()
      if (free) return item.type === 'text' ? free.toUpperCase() : free
      const picked = chosen(item)
      if (!picked.length) return null
      return picked.map((option) => (option.custom ? item.custom_text.replace('{fecha_larga}', longDate(customDate)) : option.text)).join(', ')
    }
    const question = steps.filter((item) => template.includes(`{${item.key}}`)).reduce((text, item) => text.replace(`{${item.key}}`, view(item) ?? ''), template)
    const context = steps
      .filter((item) => isVisible(item, final))
      .flatMap((item) => {
        if ((others[item.key] ?? '').trim()) return []
        return chosen(item).map((option) => (option.custom ? item.custom_context.replace('{fecha_iso}', customDate) : option.context))
      })
      .filter(Boolean)
      .join('; ')
    const rows = visible.map((item) => {
      const picked = chosen(item)
      const free = (others[item.key] ?? '').trim()
      let value = picked.length ? picked.map((option) => option.label).join(', ') : null
      if (free) value = item.type === 'text' ? free.toUpperCase() : free
      else if (picked.length === 1 && picked[0].custom) value = longDate(customDate)
      else if (picked.length === 1 && picked[0].from && picked[0].from === picked[0].to) value = `${picked[0].label} (${shortDate(picked[0].from)})`
      return { label: item.chip, value }
    })
    // Aclaración de Blessi: además del texto va lo elegido por posición ({ question, options, text }) para que el servidor lo guarde
    const answers = message.clarification
      ? visible.map((item) => {
          const free = (others[item.key] ?? '').trim()
          return { question: Number(item.key.slice(1)), options: free ? [] : chosen(item).map((option) => Number(option.value)), ...(free ? { text: free.slice(0, 120) } : {}) }
        })
      : null
    onSubmit({ question, context: context || null, summary: rows, answers })
  }

  const choose = (option) => {
    setOthers((current) => ({ ...current, [step.key]: '' }))
    setEditing(null)
    setChoices((current) => {
      const picked = Array.isArray(current[step.key]) ? current[step.key] : []
      const value = step.multiple ? (picked.includes(option.value) ? picked.filter((item) => item !== option.value) : [...picked, option.value]) : option.value
      const next = { ...current, [step.key]: value }
      steps
        .filter((item) => item.depends_on === step.key)
        .forEach((item) => {
          if (item.default) next[item.key] = defaultOf(item)
          else delete next[item.key]
        })
      return next
    })
    if (option.custom) setCalendar(true)
    if (!option.custom && !last && !step.multiple) goTo(position + 1)
  }

  const forward = () => {
    if (step.type === 'text') {
      setTried(true)
      if (!patternOk) return
    }
    if (!stepAnswered) return
    if (last) build(false)
    else goTo(position + 1)
  }

  const all = step.type === 'text' ? [] : optionsOf(step, choices)
  const filtered = search ? all.filter((option) => option.label.toLowerCase().includes(search.toLowerCase())) : all
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const shown = all.length > PAGE_SIZE && !search ? filtered.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE) : filtered
  const question = questionOf(step, steps, choices)
  const picked = pickedOf(step, choices)
  const customPicked = !other && picked.some((option) => option.custom)
  const writing = step.type === 'text' || editing === step.key || other !== ''
  const count = step.multiple ? picked.length : 0
  const showSkip = canSkip && !(step.required && !stepAnswered)
  const nextLabel = last ? 'Preguntar' : step.multiple ? 'Enviar todo' : 'Siguiente'
  const showNext = last || step.multiple || writing || customPicked
  const nextOff = disabled || !stepAnswered || (last && !allAnswered)
  const invalid = tried && !patternOk

  return (
    <View style={styles.card} {...pan.panHandlers} accessibilityLabel={message.title}>
      <Pressable style={styles.close} onPress={onDiscard} hitSlop={6} accessibilityRole="button" accessibilityLabel="Cancelar">
        <Feather name="x" size={16} color={theme.gray400} />
      </Pressable>

      <Appear key={step.key} distance={0} duration={200} style={styles.body}>
        <View style={styles.head}>
          <Text style={styles.context} numberOfLines={1}>
            {message.title} · {step.chip}
          </Text>
          <Text style={styles.question}>{question}</Text>
          {step.multiple ? <Text style={styles.hint}>Puedes marcar varias</Text> : null}
        </View>

        {step.type !== 'text' && all.length > SEARCH_FROM ? (
          <View style={styles.search}>
            <Feather name="search" size={14} color={theme.gray400} />
            <TextInput
              value={search}
              onChangeText={(value) => {
                setSearch(value)
                setPage(0)
              }}
              placeholder="Buscar…"
              placeholderTextColor={theme.gray400}
              style={styles.searchInput}
              accessibilityLabel="Buscar opción"
            />
          </View>
        ) : null}

        <View accessibilityRole={step.multiple ? undefined : 'radiogroup'} accessibilityLabel={question}>
          {shown.map((option, order) => {
            const selected = !other && matches(choices[step.key], option.value)
            return (
              <PressableScale
                key={option.value}
                scaleTo={0.99}
                style={styles.row}
                pressedStyle={styles.rowPressed}
                onPress={() => choose(option)}
                accessibilityRole={step.multiple ? 'checkbox' : 'radio'}
                accessibilityState={{ checked: selected }}
                accessibilityLabel={option.label}
              >
                {step.multiple ? (
                  <View style={[styles.check, selected && styles.checkOn]}>{selected ? <Feather name="check" size={12} color="#ffffff" /> : null}</View>
                ) : (
                  <View style={[styles.letter, selected && styles.letterOn]}>
                    <Text style={[styles.letterText, selected && styles.letterTextOn]}>{LETTERS[order] ?? order + 1}</Text>
                  </View>
                )}
                <View style={styles.text}>
                  <View style={styles.labelLine}>
                    <Text style={[styles.label, selected && styles.labelOn]}>{option.label}</Text>
                    {option.recommended ? <Text style={styles.recommended}>Recomendada</Text> : null}
                  </View>
                  {option.description ? <Text style={styles.desc}>{option.description}</Text> : null}
                </View>
                {selected && !step.multiple ? <Feather name="check" size={16} color={theme.navyText} /> : <Feather name="arrow-right" size={16} color={theme.gray400} />}
              </PressableScale>
            )
          })}
          {step.type !== 'text' && shown.length === 0 ? <Text style={styles.empty}>Sin resultados</Text> : null}

          {step.type !== 'text' && all.length > PAGE_SIZE && !search ? (
            <View style={styles.pages}>
              <Pressable style={[styles.arrow, page === 0 && styles.arrowOff]} disabled={page === 0} onPress={() => setPage(page - 1)} accessibilityRole="button" accessibilityLabel="Opciones anteriores">
                <Feather name="chevron-left" size={16} color={theme.textMuted} />
              </Pressable>
              <Text style={styles.pagesText}>
                {page + 1} / {pages}
              </Text>
              <Pressable style={[styles.arrow, page >= pages - 1 && styles.arrowOff]} disabled={page >= pages - 1} onPress={() => setPage(page + 1)} accessibilityRole="button" accessibilityLabel="Más opciones">
                <Feather name="chevron-right" size={16} color={theme.textMuted} />
              </Pressable>
            </View>
          ) : null}

          {step.type === 'date' && customPicked ? (
            <View style={styles.field}>
              <View style={styles.letter}>
                <Feather name="calendar" size={14} color={theme.textMuted} />
              </View>
              <Pressable style={styles.dateField} onPress={() => setCalendar(true)} accessibilityRole="button" accessibilityLabel="Elegir fecha">
                <Text style={[styles.dateText, !customDate && styles.datePlaceholder]}>{customDate ? longDate(customDate) : 'Elegir fecha'}</Text>
                <Feather name="chevron-down" size={16} color={theme.gray400} />
              </Pressable>
            </View>
          ) : null}

          {writing ? (
            <View style={styles.field}>
              <View style={styles.letter}>
                <Feather name="edit-2" size={13} color={theme.textMuted} />
              </View>
              <TextInput
                value={others[step.key] ?? ''}
                onChangeText={(value) => setOthers((current) => ({ ...current, [step.key]: value }))}
                onBlur={() => !other && step.type !== 'text' && setEditing(null)}
                onSubmitEditing={forward}
                placeholder={step.type === 'text' ? step.placeholder : 'Escribe tu respuesta…'}
                placeholderTextColor={theme.gray400}
                maxLength={step.type === 'text' ? 40 : 120}
                autoCapitalize={step.type === 'text' ? 'characters' : 'sentences'}
                autoFocus={step.type !== 'text' || position > 0}
                returnKeyType={last ? 'send' : 'next'}
                style={[styles.input, invalid && styles.inputInvalid]}
                accessibilityLabel={step.type === 'text' ? question : 'Otra respuesta'}
              />
            </View>
          ) : (
            <PressableScale scaleTo={0.99} style={styles.row} pressedStyle={styles.rowPressed} onPress={() => setEditing(step.key)} accessibilityRole="button" accessibilityLabel="Otra respuesta">
              <View style={styles.letter}>
                <Feather name="edit-2" size={13} color={theme.textMuted} />
              </View>
              <View style={styles.text}>
                <Text style={[styles.label, styles.labelOther]}>Otra respuesta</Text>
              </View>
            </PressableScale>
          )}
          {invalid ? <Text style={styles.error}>{step.error}</Text> : null}
        </View>
      </Appear>

      <View style={styles.foot}>
        <View style={styles.nav}>
          <Pressable style={[styles.arrow, position === 0 && styles.arrowOff]} disabled={position === 0} onPress={() => goTo(position - 1)} accessibilityRole="button" accessibilityLabel="Pregunta anterior">
            <Feather name="chevron-left" size={16} color={theme.textMuted} />
          </Pressable>
          <Text style={styles.navText}>
            {position + 1} de {visible.length}
          </Text>
          <Pressable style={[styles.arrow, (last || !stepAnswered) && styles.arrowOff]} disabled={last || !stepAnswered} onPress={() => goTo(position + 1)} accessibilityRole="button" accessibilityLabel="Pregunta siguiente">
            <Feather name="chevron-right" size={16} color={theme.textMuted} />
          </Pressable>
        </View>
        <View style={styles.actions}>
          {step.multiple ? (
            <Text style={styles.count}>
              {count} {count === 1 ? 'seleccionada' : 'seleccionadas'}
            </Text>
          ) : null}
          {showSkip ? (
            <Pressable style={[styles.skip, disabled && styles.off]} disabled={disabled} onPress={() => build(true)} accessibilityRole="button">
              <Text style={styles.skipText}>Omitir</Text>
            </Pressable>
          ) : null}
          {showNext ? (
            <PressableScale scaleTo={0.96} style={[styles.next, nextOff && styles.off]} disabled={nextOff} onPress={forward} accessibilityRole="button">
              <Text style={styles.nextText}>{nextLabel}</Text>
            </PressableScale>
          ) : null}
        </View>
      </View>

      {calendar ? (
        <CalendarSheet
          open={calendar}
          title={question}
          value={customDate ? new Date(`${customDate}T00:00:00`) : new Date()}
          onPick={(date) => {
            setCalendar(false)
            setCustomDate(toIso(date))
          }}
          onClose={() => setCalendar(false)}
        />
      ) : null}
    </View>
  )
}

export default QuestionCard
