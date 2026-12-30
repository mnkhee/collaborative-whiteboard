import type { BoardElement, Camera } from '../types/whiteboard'

export const MIN_ZOOM = 0.1
export const MAX_ZOOM = 5

export interface WorldRect {
  x: number
  y: number
  width: number
  height: number
}

export function clampZoom(zoom: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom))
}

/** Converts a viewport/stage pointer coordinate into infinite world space. */
export function screenToWorld(
  screenX: number,
  screenY: number,
  camera: Camera
): { x: number; y: number } {
  return {
    x: (screenX - camera.x) / camera.zoom,
    y: (screenY - camera.y) / camera.zoom,
  }
}

/** Converts a world-space coordinate back into viewport/stage space. */
export function worldToScreen(
  worldX: number,
  worldY: number,
  camera: Camera
): { x: number; y: number } {
  return {
    x: worldX * camera.zoom + camera.x,
    y: worldY * camera.zoom + camera.y,
  }
}

export function normalizeRect(
  x1: number,
  y1: number,
  x2: number,
  y2: number
): WorldRect {
  return {
    x: Math.min(x1, x2),
    y: Math.min(y1, y2),
    width: Math.abs(x2 - x1),
    height: Math.abs(y2 - y1),
  }
}

export function getElementBounds(el: BoardElement): WorldRect {
  if (el.type === 'pen' || el.type === 'arrow') {
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity

    for (let i = 0; i < el.points.length; i += 2) {
      const px = el.x + el.points[i]
      const py = el.y + el.points[i + 1]
      if (px < minX) minX = px
      if (py < minY) minY = py
      if (px > maxX) maxX = px
      if (py > maxY) maxY = py
    }

    if (!Number.isFinite(minX)) {
      return { x: el.x, y: el.y, width: 0, height: 0 }
    }

    return {
      x: minX,
      y: minY,
      width: maxX - minX,
      height: maxY - minY,
    }
  }

  return normalizeRect(el.x, el.y, el.x + el.width, el.y + el.height)
}

export function rectsIntersect(a: WorldRect, b: WorldRect): boolean {
  return (
    a.x <= b.x + b.width &&
    a.x + a.width >= b.x &&
    a.y <= b.y + b.height &&
    a.y + a.height >= b.y
  )
}