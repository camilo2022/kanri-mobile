import { useEffect, useImperativeHandle, useRef } from 'react'

/** Marco del mapa en la vista web de desarrollo: el mismo contrato que MapFrame.js, con un iframe aislado. */
const MapFrame = ({ ref, html, onMessage }) => {
  const frame = useRef(null)
  const callback = useRef(onMessage)
  useEffect(() => {
    callback.current = onMessage
  })

  useImperativeHandle(ref, () => ({
    send: (message) => frame.current?.contentWindow?.postMessage(JSON.stringify(message), '*'),
  }))

  useEffect(() => {
    const receive = (event) => {
      if (event.source === frame.current?.contentWindow) callback.current(JSON.parse(event.data))
    }
    window.addEventListener('message', receive)
    return () => window.removeEventListener('message', receive)
  }, [])

  return <iframe ref={frame} title="Mapa" srcDoc={html} sandbox="allow-scripts" style={{ border: 0, width: '100%', height: '100%', display: 'block' }} />
}

export default MapFrame
