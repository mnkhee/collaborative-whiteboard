import { useEffect, useState } from 'react'
import {
  MousePointer2,
  Pencil,
  Square,
  Circle,
  MoveRight,
  Type,
} from 'lucide-react'
import { CanvasStage } from './components/CanvasStage'
import { getRoomIdFromUrl, initYjsSync } from './collab/yjsSync'
import { useWhiteboardStore } from './store/useWhiteboardStore'
import type { ToolType } from './types/whiteboard'

const TOOLS: { id: ToolType; label: string; icon: React.ReactNode }[] = [
  { id: 'select', label: 'Select', icon: <MousePointer2 className="h-4 w-4" /> },
  { id: 'pen', label: 'Pen', icon: <Pencil className="h-4 w-4" /> },
  { id: 'rect', label: 'Rectangle', icon: <Square className="h-4 w-4" /> },
  { id: 'ellipse', label: 'Ellipse', icon: <Circle className="h-4 w-4" /> },
  { id: 'arrow', label: 'Arrow', icon: <MoveRight className="h-4 w-4" /> },
  { id: 'text', label: 'Text', icon: <Type className="h-4 w-4" /> },
]

const COLORS = ['#18181b', '#ef4444', '#3b82f6', '#22c55e', '#f59e0b']

export default function App() {
  const activeTool = useWhiteboardStore((s) => s.activeTool)
  const strokeColor = useWhiteboardStore((s) => s.strokeColor)
  const zoom = useWhiteboardStore((s) => s.camera.zoom)
  const setActiveTool = useWhiteboardStore((s) => s.setActiveTool)
  const setStrokeColor = useWhiteboardStore((s) => s.setStrokeColor)
  const resetCamera = useWhiteboardStore((s) => s.resetCamera)

  const [roomId] = useState(() => getRoomIdFromUrl())
  const [status, setStatus] = useState<'connecting' | 'connected' | 'disconnected'>('connecting')

  useEffect(() => {
    const conn = initYjsSync(roomId)

    const onStatus = (event: { status: 'connecting' | 'connected' | 'disconnected' }) => {
      setStatus(event.status)
    }

    setStatus(conn.provider.wsconnected ? 'connected' : 'connecting')
    conn.provider.on('status', onStatus)

    return () => {
      conn.provider.off('status', onStatus)
    }
  }, [roomId])

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-neutral-50 text-neutral-900">
      {/* Floating Toolbar */}
      <div className="fixed top-4 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1 rounded-xl border border-neutral-200 bg-white p-1.5 shadow-sm">
        {TOOLS.map((tool) => (
          <button
            key={tool.id}
            onClick={() => setActiveTool(tool.id)}
            title={tool.label}
            className={`rounded-lg p-2 transition-colors ${
              activeTool === tool.id
                ? 'bg-neutral-900 text-white'
                : 'text-neutral-600 hover:bg-neutral-100'
            }`}
          >
            {tool.icon}
          </button>
        ))}

        <div className="mx-1 h-5 w-px bg-neutral-200" />

        <div className="flex items-center gap-1.5 px-1">
          {COLORS.map((color) => (
            <button
              key={color}
              onClick={() => setStrokeColor(color)}
              style={{ backgroundColor: color }}
              aria-label={`Set stroke color ${color}`}
              className={`h-5 w-5 rounded-full transition-transform ${
                strokeColor === color
                  ? 'scale-110 ring-2 ring-neutral-400 ring-offset-1'
                  : 'hover:scale-105'
              }`}
            />
          ))}
        </div>
      </div>

      {/* Room & Sync Status */}
      <div className="fixed top-4 left-4 z-10 flex items-center gap-2 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs text-neutral-600 shadow-sm">
        <span
          className={`h-2 w-2 rounded-full ${
            status === 'connected'
              ? 'bg-emerald-500'
              : status === 'connecting'
                ? 'bg-amber-400'
                : 'bg-neutral-400'
          }`}
        />
        <span className="font-medium text-neutral-800">{roomId}</span>
        <span className="text-neutral-400">({status})</span>
      </div>

      {/* Infinite Konva Canvas */}
      <main className="h-full w-full">
        <CanvasStage />
      </main>

      {/* Zoom Readout / Reset Button */}
      <button
        onClick={resetCamera}
        title="Reset view to 100%"
        className="fixed right-4 bottom-4 rounded-lg border border-neutral-200 bg-white px-2.5 py-1 text-xs font-medium text-neutral-600 shadow-sm hover:bg-neutral-50"
      >
        {Math.round(zoom * 100)}%
      </button>
    </div>
  )
}