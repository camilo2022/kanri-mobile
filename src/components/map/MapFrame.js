import { useImperativeHandle, useRef, useState } from 'react'
import { WebView } from 'react-native-webview'
import { USER_AGENT } from './tiles'

/**
 * Marco del mapa en el celular: una vista web que solo muestra la página incluida en la app (map/page.js). No navega a
 * ninguna parte, no lee archivos y no tiene acceso a la ubicación. En el navegador se usa MapFrame.web.js.
 *
 * @param {string} html
 * @param {Function} onMessage - (mensaje) => void
 * @param {{ current: { send: Function } }} ref - send(mensaje)
 */
const MapFrame = ({ ref, html, onMessage }) => {
  const view = useRef(null)
  const [attempt, setAttempt] = useState(0)

  useImperativeHandle(ref, () => ({
    // `<` y los separadores de línea van escapados: el mensaje siempre es un dato, nunca código
    send: (message) => {
      const json = JSON.stringify(message).replace(/[<\u2028\u2029]/g, (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`)
      view.current?.injectJavaScript(`window.kanriMap&&window.kanriMap(${json});true;`)
    },
  }))

  // El sistema puede cerrar la vista web por falta de memoria: se vuelve a crear y la página pide otra vez los datos
  const restart = () => setAttempt((current) => current + 1)

  return (
    <WebView
      key={attempt}
      ref={view}
      source={{ html }}
      // Con la lista abierta decide la línea siguiente: se rechaza todo lo que no sea la propia página (con la lista cerrada,
      // la librería intentaría abrirlo en el navegador del celular)
      originWhitelist={['*']}
      onShouldStartLoadWithRequest={(request) => request.url.startsWith('about:')}
      userAgent={USER_AGENT}
      onMessage={(event) => onMessage(JSON.parse(event.nativeEvent.data))}
      onRenderProcessGone={restart}
      onContentProcessDidTerminate={restart}
      allowFileAccess={false}
      domStorageEnabled={false}
      scrollEnabled={false}
      bounces={false}
      overScrollMode="never"
      setBuiltInZoomControls={false}
      textZoom={100}
      style={{ flex: 1, backgroundColor: 'transparent' }}
    />
  )
}

export default MapFrame
