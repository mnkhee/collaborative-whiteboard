import { useEffect, useRef, useState } from 'react'
import { Layer, Rect, Stage } from 'react-konva'
import type Konva from 'konva'
import { useWhiteboardStore } from '../store/useWhiteboardStore'
import { clampZoom, screenToWorld } from '../utils/coordinates'

const ZOOM_SCALE_BY = 1.08

export function CanvasStage() {
  const stageRef = useRef<Konva.Stage>(null)
  const [size, setSize] = useState({
    width: window.innerWidth,
    height: window.innerHeight,
  })
  const [isSpacePressed, setIsSpacePressed] = useState(false)
  const [isPanning, setIsPanning] = useState(false)
  const panStartRef = useRef<{ x: number; y: number; camX: number; camY: number } | null>(null)

  const camera = useWhiteboardStore((s) => s.camera)
  const setCamera = useWhiteboardStore((s) => s.setCamera)

  // keep stage matched to viewport size
  useEffect(() => {
    const handleResize = () => {
      setSize({ width: window.innerWidth, height: window.innerHeight })
    }
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  // track Spacebar for Space + Drag panning
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !e.repeat) {
        setIsSpacePressed(true)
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
  }, [])

  // wheel: Ctrl/Cmd + wheel zooms toward cursor; plain scroll pans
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

  // middle click or Space + Left-click starts panning
  const handleMouseDown = (e: Konva.KonvaEventObject<MouseEvent>) => {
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
    }
  }

  const handleMouseMove = (e: Konva.KonvaEventObject<MouseEvent>) => {
    if (!isPanning || !panStartRef.current) return
    const dx = e.evt.clientX - panStartRef.current.x
    const dy = e.evt.clientY - panStartRef.current.y
    setCamera({
      x: panStartRef.current.camX + dx,
      y: panStartRef.current.camY + dy,
    })
  }

  const handleMouseUp = () => {
    if (isPanning) {
      setIsPanning(false)
      panStartRef.current = null
    }
  }

  // CSS dot grid synced to world camera
  const gridSpacing = 28 * camera.zoom
  const gridStyle: React.CSSProperties = {
    backgroundImage: `radial-gradient(circle, #d4d4d8 ${Math.max(1, 1.2 * camera.zoom)}px, transparent 1px)`,
    backgroundSize: `${gridSpacing}px ${gridSpacing}px`,
    backgroundPosition: `${camera.x}px ${camera.y}px`,
  }

  const cursorClass = isPanning
    ? 'cursor-grabbing'
    : isSpacePressed
      ? 'cursor-grab'
      : 'cursor-default'

  return (
    <div className={`h-full w-full ${cursorClass}`} style={gridStyle}>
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
        onMouseLeave={handleMouseUp}
      >
        <Layer>
          {/* Temporary reference shape at world origin (0, 0) so you can verify pan/zoom */}
          <Rect
            x={100}
            y={100}
            width={160}
            height={100}
            fill="#ffffff"
            stroke="#3b82f6"
            strokeWidth={2}
            cornerRadius={8}
            shadowColor="#000000"
            shadowBlur={10}
            shadowOpacity={0.08}
          />
        </Layer>
      </Stage>
    </div>
  )
}