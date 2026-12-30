import { useCallback, useRef, useState } from 'react'
import { ScrollView, Text, View } from 'react-native'
import { useFocusEffect } from 'expo-router'
import { useEvent, useEventListener } from 'expo'
import { useVideoPlayer, VideoView } from 'expo-video'
import Feather from '@expo/vector-icons/Feather'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { NAV_SPACE, radius, size } from '../../theme/layout'
import Button from '../../components/Button'
import PageCard from '../../components/PageCard'
import PressableScale from '../../components/PressableScale'
import Spinner from '../../components/Spinner'
import { videosLabel, videoUrl } from './guides'

/**
 * Reproductor de las guías de un rol, como un curso: un solo video cargado, fijo arriba, y debajo la lista de todos
 * agrupada por permiso. El primero espera a que se toque reproducir; los que se eligen de la lista (o con Anterior y
 * Siguiente) y el que sigue al terminar uno arrancan solos.
 */
const makeStyles = (t) => ({
  stage: { width: '100%', aspectRatio: 16 / 9, backgroundColor: '#000000' },
  video: { width: '100%', height: '100%' },
  cover: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 16 },
  error: { backgroundColor: '#000000' },
  errorText: { fontFamily: font.interSemi, fontSize: 14, color: t.onBrand, textAlign: 'center' },
  scroll: { paddingHorizontal: 12, paddingTop: 12, paddingBottom: 32 + NAV_SPACE },
  name: { fontFamily: font.montserratBold, fontSize: 16, color: t.textEmphasis },
  detail: { fontFamily: font.inter, fontSize: 13, color: t.textMuted, marginTop: 2 },
  steps: { flexDirection: 'row', gap: 8, marginTop: 14 },
  step: { flex: 1 },
  group: { fontFamily: font.interBold, fontSize: 11, letterSpacing: 0.4, textTransform: 'uppercase', color: t.gray500, marginTop: 8, marginBottom: 4, paddingHorizontal: 8 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: size.touch + 8, padding: 8, borderWidth: 1, borderColor: 'transparent', borderRadius: radius.input },
  itemActive: { borderColor: t.borderStrong, backgroundColor: t.surfaceAlt },
  number: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: t.gray100 },
  numberActive: { backgroundColor: t.navy },
  numberText: { fontFamily: font.interBold, fontSize: 12, color: t.gray500 },
  itemName: { fontFamily: font.inter, fontSize: 14, color: t.textEmphasis },
  itemNameActive: { fontFamily: font.interSemi, color: t.navyText },
  state: { fontFamily: font.interSemi, fontSize: 11, color: t.blue, marginTop: 1 },
})

const FULLSCREEN = { enable: true }

const GuidePlayer = ({ groups }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const [index, setIndex] = useState(0)
  // Se pidió reproducir un video que todavía está cargando: arranca cuando quede listo
  const pendingPlay = useRef(false)

  const videos = groups.flatMap((group) => group.videos.map((video) => ({ ...video, group: group.title })))
  // Si se actualizan los permisos y quedan menos videos, vuelve al primero
  const current = index < videos.length ? index : 0
  const video = videos[current]
  const source = videoUrl(video.path)

  // Al cambiar `source` el mismo reproductor carga el nuevo video (así no se sale de la pantalla completa)
  const player = useVideoPlayer(source)
  const { status } = useEvent(player, 'statusChange', { status: player.status })

  const select = (next) => {
    if (next === current) {
      player.play()
      return
    }
    pendingPlay.current = true
    setIndex(next)
  }

  const retry = () => {
    pendingPlay.current = true
    player.replaceAsync(source).catch(() => {})
  }

  useEventListener(player, 'statusChange', (event) => {
    if (event.status !== 'readyToPlay' || !pendingPlay.current) return
    pendingPlay.current = false
    player.play()
  })

  useEventListener(player, 'playToEnd', () => {
    if (current < videos.length - 1) select(current + 1)
  })

  // Al ir a otra pantalla el video no sigue sonando debajo
  useFocusEffect(
    useCallback(
      () => () => {
        pendingPlay.current = false
        try {
          player.pause()
        } catch {
          // la pantalla se cerró y el reproductor ya se liberó
        }
      },
      [player],
    ),
  )

  let position = 0

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.stage}>
        <VideoView player={player} style={styles.video} contentFit="contain" nativeControls fullscreenOptions={FULLSCREEN} />
        {status === 'loading' ? (
          <View style={styles.cover} pointerEvents="none">
            <Spinner light />
          </View>
        ) : null}
        {status === 'error' || !source ? (
          <View style={[styles.cover, styles.error]}>
            <Text style={styles.errorText}>No se pudo cargar el video</Text>
            {source ? <Button variant="light" size="sm" icon="refresh-cw" title="Reintentar" onPress={retry} /> : null}
          </View>
        ) : null}
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <PageCard>
          <Text style={styles.name}>{video.name}</Text>
          <Text style={styles.detail}>
            {video.group} · video {current + 1} de {videos.length}
          </Text>
          {videos.length > 1 ? (
            <View style={styles.steps}>
              {current > 0 ? <Button variant="light" size="sm" icon="chevron-left" title="Anterior" onPress={() => select(current - 1)} style={styles.step} /> : null}
              {current < videos.length - 1 ? (
                <Button variant="save" size="sm" icon="chevron-right" iconRight title="Siguiente" onPress={() => select(current + 1)} style={styles.step} />
              ) : null}
            </View>
          ) : null}
        </PageCard>

        <PageCard title="Contenido" aside={<Text style={styles.detail}>{videosLabel(videos.length)}</Text>}>
          {groups.map((group) => (
            <View key={group.id}>
              {groups.length > 1 ? <Text style={styles.group}>{group.title}</Text> : null}
              {group.videos.map((item) => {
                const itemIndex = position++
                const active = itemIndex === current
                return (
                  <PressableScale
                    key={item.id}
                    scaleTo={0.98}
                    style={[styles.item, active && styles.itemActive]}
                    onPress={() => select(itemIndex)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                  >
                    <View style={[styles.number, active && styles.numberActive]}>
                      {active ? <Feather name="play" size={13} color={theme.onBrand} /> : <Text style={styles.numberText}>{itemIndex + 1}</Text>}
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.itemName, active && styles.itemNameActive]}>{item.name}</Text>
                      {active ? <Text style={styles.state}>Reproduciendo</Text> : null}
                    </View>
                  </PressableScale>
                )
              })}
            </View>
          ))}
        </PageCard>
      </ScrollView>
    </View>
  )
}

export default GuidePlayer
