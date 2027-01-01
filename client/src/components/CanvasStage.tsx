import { useEffect, useRef, useState } from 'react'
import { Arrow, Ellipse, Layer, Line, Rect, Stage, Transformer } from 'react-konva'
import type Konva from 'konva'
import {
  setLocalCursor,
  setLocalSelection,
  subscribePeers,
  type PeerPresence,
} from '../collab/yjsSync'
import { RemoteCursorsLayer } from './RemoteCursorsLayer'
import { useWhiteboardStore } from '../store/useWhiteboardStore'
import type { BoardElement } from '../types/whiteboard'
import {
  clampZoom,
  getElementBounds,
  normalizeRect,
  rectsIntersect,
  screenToWorld,
} from '../utils/coordinates'

const ZOOM_SCALE_BY = 1.08

interface CanvasStageProps {
  roomId: string
}

interface MarqueeBox {
  startX: number
  startY: number
  currentX: number
  currentY: number
}

export function CanvasStage({ roomId }: CanvasStageProps) {
  const stageRef = useRef<Konva.Stage>(null)
  const transformerRef = useRef<Konva.Transformer>(null)
  const shapeRefs = useRef<Map<string, Konva.Node>>(new Map())

  const [size, setSize] = useState({
    width: window.innerWidth,
    height: window.innerHeight,
  })
  const [isSpacePressed, setIsSpacePressed] = useState(false)
  const [isPanning, setIsPanning] = useState(false)
  const panStartRef = useRef<{ x: number; y: number; camX: number; camY: number } | null>(null)

  const [draftId, setDraftId] = useState<string | null>(null)
  const draftIdRef = useRef<string | null>(null)
  const [marquee, setMarquee] = useState<MarqueeBox | null>(null)
  const didMarqueeRef = useRef(false)
  const lastCursorSentRef = useRef(0)

  const [peers, setPeers] = useState<PeerPresence[]>([])

  const activeTool = useWhiteboardStore((s) => s.activeTool)
  const strokeColor = useWhiteboardStore((s) => s.strokeColor)
  const strokeWidth = useWhiteboardStore((s) => s.strokeWidth)
  const selectedIds = useWhiteboardStore((s) => s.selectedIds)
  const camera = useWhiteboardStore((s) => s.camera)
  const elements = useWhiteboardStore((s) => s.elements)

  const setCamera = useWhiteboardStore((s) => s.setCamera)
  const setSelectedId = useWhiteboardStore((s) => s.setSelectedId)
  const setSelectedIds = useWhiteboardStore((s) => s.setSelectedIds)
  const checkpointHistory = useWhiteboardStore((s) => s.checkpointHistory)
  const addElement = useWhiteboardStore((s) => s.addElement)
  const updateElement = useWhiteboardStore((s) => s.updateElement)
  const deleteSelectedElements = useWhiteboardStore((s) => s.deleteSelectedElements)
  const undo = useWhiteboardStore((s) => s.undo)
  const redo = useWhiteboardStore((s) => s.redo)

  const setDraft = (id: string | null) => {
    draftIdRef.current = id
    setDraftId(id)
  }

  // Keep Stage matched to viewport size
  useEffect(() => {
    const handleResize = () => {
      setSize({ width: window.innerWidth, height: window.innerHeight })
    }
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  // Subscribe to remote awareness peers
  useEffect(() => {
    return subscribePeers(setPeers)
  }, [roomId])

  // Broadcast local selection to awareness
  useEffect(() => {
    setLocalSelection(selectedIds)
  }, [selectedIds])

  // Keyboard shortcuts: Undo/Redo, Space for pan, Backspace/Delete for selected shapes
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return
      }

      const mod = e.metaKey || e.ctrlKey
      const key = e.key.toLowerCase()

      if (mod && key === 'z' && !e.shiftKey) {
        e.preventDefault()
        setDraft(null)
        undo()
        return
      }

      if ((e.ctrlKey && key === 'y') || (e.metaKey && e.shiftKey && key === 'z')) {
        e.preventDefault()
        setDraft(null)
        redo()
        return
      }

      if (e.code === 'Space' && !e.repeat) {
        setIsSpacePressed(true)
      }
      if ((e.key === 'Backspace' || e.key === 'Delete') && selectedIds.length > 0) {
        deleteSelectedElements(selectedIds)
      }
    }

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setIsSpacePressed(false)
        setIsPanning(false)
        panStartRef.current = null
      }
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
    }
  }, [selectedIds, deleteSelectedElements, undo, redo])

  // Attach Konva Transformer to all currently selected shapes
  useEffect(() => {
    const transformer = transformerRef.current
    if (!transformer) return

    if (selectedIds.length > 0 && activeTool === 'select') {
      const nodes = selectedIds
        .map((id) => shapeRefs.current.get(id))
        .filter((node): node is Konva.Node => Boolean(node))
      transformer.nodes(nodes)
    } else {
      transformer.nodes([])
    }
    transformer.getLayer()?.batchDraw()
  }, [selectedIds, activeTool, elements])

  const getWorldPointer = () => {
    const stage = stageRef.current
    if (!stage) return null
    const pointer = stage.getPointerPosition()
    if (!pointer) return null
    return screenToWorld(pointer.x, pointer.y, camera)
  }

  // Wheel: Ctrl/Cmd + wheel zooms toward cursor; plain scroll pans
  const handleWheel = (e: Konva.KonvaEventObject<WheelEvent>) => {
    e.evt.preventDefault()
    const stage = stageRef.current
    if (!stage) return

    if (e.evt.ctrlKey || e.evt.metaKey) {
      const pointer = stage.getPointerPosition()
      if (!pointer) return

      const worldPoint = screenToWorld(pointer.x, pointer.y, camera)
      const direction = e.evt.deltaY > 0 ? -1 : 1
      const nextZoom = clampZoom(
        direction > 0 ? camera.zoom * ZOOM_SCALE_BY : camera.zoom / ZOOM_SCALE_BY
      )

      setCamera({
        zoom: nextZoom,
        x: pointer.x - worldPoint.x * nextZoom,
        y: pointer.y - worldPoint.y * nextZoom,
      })
    } else {
      setCamera({
        x: camera.x - e.evt.deltaX,
        y: camera.y - e.evt.deltaY,
      })
    }
  }

  const handleMouseDown = (e: Konva.KonvaEventObject<MouseEvent>) => {
    // 0. Right-click marquee selection box
    if (e.evt.button === 2) {
      e.evt.preventDefault()
      const pos = getWorldPointer()
      if (!pos) return
      didMarqueeRef.current = false
      setMarquee({
        startX: pos.x,
        startY: pos.y,
        currentX: pos.x,
        currentY: pos.y,
      })
      return
    }

    // 1. Pan mode (middle-click or Space + left-click)
    const isMiddleButton = e.evt.button === 1
    if (isMiddleButton || (isSpacePressed && e.evt.button === 0)) {
      e.evt.preventDefault()
      setIsPanning(true)
      panStartRef.current = {
        x: e.evt.clientX,
        y: e.evt.clientY,
        camX: camera.x,
        camY: camera.y,
      }
      return
    }

    if (e.evt.button !== 0) return

    // 2. Select mode: clicking empty canvas deselects
    if (activeTool === 'select') {
      if (e.target === e.target.getStage()) {
        setSelectedId(null)
      }
      return
    }

    // 3. Drawing mode: create a new draft element
    const pos = getWorldPointer()
    if (!pos) return

    const id = crypto.randomUUID()
    setSelectedId(null)
    setDraft(id)

    const base = {
      id,
      x: pos.x,
      y: pos.y,
      width: 0,
      height: 0,
      stroke: strokeColor,
      strokeWidth,
    }

    if (activeTool === 'pen') {
      addElement({ ...base, type: 'pen', x: 0, y: 0, points: [pos.x, pos.y] })
    } else if (activeTool === 'rect') {
      addElement({ ...base, type: 'rect', cornerRadius: 4 })
    } else if (activeTool === 'ellipse') {
      addElement({ ...base, type: 'ellipse' })
    } else if (activeTool === 'arrow') {
      addElement({ ...base, type: 'arrow', x: 0, y: 0, points: [pos.x, pos.y, pos.x, pos.y] })
    }
  }

  const handleMouseMove = (e: Konva.KonvaEventObject<MouseEvent>) => {
    const pos = getWorldPointer()
    if (pos) {
      const now = performance.now()
      if (now - lastCursorSentRef.current > 25) {
        lastCursorSentRef.current = now
        setLocalCursor(pos)
      }
    }

    if (marquee) {
      if (!pos) return
      const moved =
        Math.hypot(pos.x - marquee.startX, pos.y - marquee.startY) * camera.zoom > 4
      if (moved) {
        didMarqueeRef.current = true
      }
      setMarquee({
        ...marquee,
        currentX: pos.x,
        currentY: pos.y,
      })
      return
    }

    if (isPanning && panStartRef.current) {
      const dx = e.evt.clientX - panStartRef.current.x
      const dy = e.evt.clientY - panStartRef.current.y
      setCamera({
        x: panStartRef.current.camX + dx,
        y: panStartRef.current.camY + dy,
      })
      return
    }

    const activeDraftId = draftIdRef.current
    if (!activeDraftId) return
    const current = useWhiteboardStore.getState().elements[activeDraftId]
    if (!current || !pos) return

    if (current.type === 'pen') {
      updateElement(activeDraftId, { points: [...current.points, pos.x, pos.y] }, false)
    } else if (current.type === 'rect' || current.type === 'ellipse') {
      updateElement(
        activeDraftId,
        {
          width: pos.x - current.x,
          height: pos.y - current.y,
        },
        false
      )
    } else if (current.type === 'arrow') {
      updateElement(
        activeDraftId,
        {
          points: [current.points[0], current.points[1], pos.x, pos.y],
        },
        false
      )
    }
  }

  const handleMouseUp = () => {
    if (marquee) {
      if (didMarqueeRef.current) {
        const latestElements = useWhiteboardStore.getState().elements
        const box = normalizeRect(
          marquee.startX,
          marquee.startY,
          marquee.currentX,
          marquee.currentY
        )
        const matchedIds = Object.values(latestElements)
          .filter((el) => !el.isDeleted && rectsIntersect(box, getElementBounds(el)))
          .map((el) => el.id)
        setSelectedIds(matchedIds)
      }
      setMarquee(null)
    }
    if (isPanning) {
      setIsPanning(false)
      panStartRef.current = null
    }
    if (draftIdRef.current) {
      setDraft(null)
    }
  }

  const handleMouseLeave = () => {
    handleMouseUp()
    setLocalCursor(null)
  }

  const registerRef = (id: string) => (node: Konva.Node | null) => {
    if (node) {
      shapeRefs.current.set(id, node)
    } else {
      shapeRefs.current.delete(id)
    }
  }

  const renderElement = (el: BoardElement) => {
    const isSelectable = activeTool === 'select' && !marquee
    const commonProps = {
      id: el.id,
      ref: registerRef(el.id),
      listening: isSelectable,
      draggable: isSelectable,
      onClick: (e: Konva.KonvaEventObject<MouseEvent>) => {
        if (e.evt.button !== 0 || didMarqueeRef.current) return
        if (activeTool === 'select') setSelectedId(el.id)
      },
      onTap: () => {
        if (activeTool === 'select') setSelectedId(el.id)
      },
      onDragStart: () => {
        checkpointHistory()
      },
      onDragEnd: (e: Konva.KonvaEventObject<DragEvent>) => {
        updateElement(
          el.id,
          {
            x: e.target.x(),
            y: e.target.y(),
          },
          false
        )
      },
    }

    switch (el.type) {
      case 'pen':
        return (
          <Line
            key={el.id}
            {...commonProps}
            x={el.x}
            y={el.y}
            points={el.points}
            stroke={el.stroke}
            strokeWidth={el.strokeWidth}
            lineCap="round"
            lineJoin="round"
            tension={0.4}
          />
        )
      case 'rect': {
        const x = el.width < 0 ? el.x + el.width : el.x
        const y = el.height < 0 ? el.y + el.height : el.y
        return (
          <Rect
            key={el.id}
            {...commonProps}
            x={x}
            y={y}
            width={Math.abs(el.width)}
            height={Math.abs(el.height)}
            stroke={el.stroke}
            strokeWidth={el.strokeWidth}
            cornerRadius={el.cornerRadius}
          />
        )
      }
      case 'ellipse': {
        const radiusX = Math.abs(el.width) / 2
        const radiusY = Math.abs(el.height) / 2
        return (
          <Ellipse
            key={el.id}
            {...commonProps}
            x={el.x + el.width / 2}
            y={el.y + el.height / 2}
            radiusX={radiusX}
            radiusY={radiusY}
            stroke={el.stroke}
            strokeWidth={el.strokeWidth}
          />
        )
      }
      case 'arrow':
        return (
          <Arrow
            key={el.id}
            {...commonProps}
            x={el.x}
            y={el.y}
            points={el.points}
            stroke={el.stroke}
            fill={el.stroke}
            strokeWidth={el.strokeWidth}
            pointerLength={10}
            pointerWidth={10}
          />
        )
      default:
        return null
    }
  }

  // CSS dot grid synced to world camera
  const gridSpacing = 28 * camera.zoom
  const gridStyle: React.CSSProperties = {
    backgroundImage: `radial-gradient(circle, #d4d4d8 ${Math.max(1, 1.2 * camera.zoom)}px, transparent 1px)`,
    backgroundSize: `${gridSpacing}px ${gridSpacing}px`,
    backgroundPosition: `${camera.x}px ${camera.y}px`,
  }

  const cursorClass = marquee
    ? 'cursor-crosshair'
    : isPanning
      ? 'cursor-grabbing'
      : isSpacePressed
        ? 'cursor-grab'
        : activeTool === 'select'
          ? 'cursor-default'
          : 'cursor-crosshair'

  const marqueeRect = marquee
    ? normalizeRect(marquee.startX, marquee.startY, marquee.currentX, marquee.currentY)
    : null

  return (
    <div
      className={`h-full w-full touch-none select-none ${cursorClass}`}
      style={gridStyle}
      onContextMenu={(e) => e.preventDefault()}
    >
      <Stage
        ref={stageRef}
        width={size.width}
        height={size.height}
        x={camera.x}
        y={camera.y}
        scaleX={camera.zoom}
        scaleY={camera.zoom}
        onWheel={handleWheel}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseLeave}
      >
        <Layer>
          {Object.values(elements).map(renderElement)}
          <Transformer ref={transformerRef} rotateEnabled={false} />
          {marqueeRect && (
            <Rect
              x={marqueeRect.x}
              y={marqueeRect.y}
              width={marqueeRect.width}
              height={marqueeRect.height}
              fill="rgba(59, 130, 246, 0.12)"
              stroke="#3b82f6"
              strokeWidth={1 / camera.zoom}
              dash={[6 / camera.zoom, 4 / camera.zoom]}
              listening={false}
            />
          )}
        </Layer>
        <RemoteCursorsLayer peers={peers} zoom={camera.zoom} />
      </Stage>
    </div>
  )
}