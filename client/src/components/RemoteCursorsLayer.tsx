import { Group, Label, Layer, Line, Tag, Text } from 'react-konva'
import type { PeerPresence } from '../collab/yjsSync'

interface RemoteCursorsLayerProps {
  peers: PeerPresence[]
  zoom: number
}

export function RemoteCursorsLayer({ peers, zoom }: RemoteCursorsLayerProps) {
  const invZoom = 1 / zoom

  return (
    <Layer listening={false}>
      {peers.map((peer) => {
        if (!peer.cursor) return null
        return (
          <Group key={peer.clientId} x={peer.cursor.x} y={peer.cursor.y}>
            <Line
              points={[0, 0, 0, 16 * invZoom, 4.5 * invZoom, 12.5 * invZoom, 11 * invZoom, 12.5 * invZoom]}
              closed
              fill={peer.color}
              stroke="#ffffff"
              strokeWidth={1.25 * invZoom}
              lineJoin="round"
            />
            <Label x={10 * invZoom} y={14 * invZoom} scaleX={invZoom} scaleY={invZoom}>
              <Tag fill={peer.color} cornerRadius={4} />
              <Text
                text={peer.name}
                fill="#ffffff"
                fontSize={11}
                fontStyle="600"
                padding={4}
              />
            </Label>
          </Group>
        )
      })}
    </Layer>
  )
}