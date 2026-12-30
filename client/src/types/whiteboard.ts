export type ToolType = 'select' | 'pen' | 'rect' | 'ellipse' | 'arrow' | 'text'

export interface BaseElement {
  id: string
  x: number
  y: number
  width: number
  height: number
  stroke: string
  strokeWidth: number
  fill?: string
  rotation?: number
  opacity?: number
  isDeleted?: boolean
}

export interface PenElement extends BaseElement {
  type: 'pen'
  /** flat coordinate array for Konva: [x1, y1, x2, y2, ...] */
  points: number[]
}

export interface RectElement extends BaseElement {
  type: 'rect'
  cornerRadius?: number
}

export interface EllipseElement extends BaseElement {
  type: 'ellipse'
}

export interface ArrowElement extends BaseElement {
  type: 'arrow'
  /** flat coordinate array for Konva: [startX, startY, endX, endY] */
  points: number[]
}

export interface TextElement extends BaseElement {
  type: 'text'
  text: string
  fontSize: number
}

export type BoardElement =
  | PenElement
  | RectElement
  | EllipseElement
  | ArrowElement
  | TextElement

export interface Camera {
  x: number
  y: number
  zoom: number
}