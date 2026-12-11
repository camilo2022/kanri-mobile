import AssistantAvatar from './AssistantAvatar'

/** Blessi sin marco ni círculo, para burbujas, encabezados y estados vacíos. `animated={false}` lo deja quieto. En temporada, desde 150 px también cae nieve. */
const BlessiMark = ({ size = 40, state = 'idle', animated = true }) => <AssistantAvatar decorative size={size} state={state} idleWave={false} animated={animated} decorations={false} snow={size >= 150} />

export default BlessiMark
