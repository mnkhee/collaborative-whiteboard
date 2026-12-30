import { create } from 'zustand'
import type { BoardElement, Camera, ToolType } from '../types/whiteboard'

interface WhiteboardStore {
  // Tool & style state
  activeTool: ToolType
  strokeColor: string
  strokeWidth: number

  // Selection & viewport state
  selectedId: string | null
  selectedIds: string[]
  camera: Camera

  // Local board elements (backed by Y.Map in Step 4)
  elements: Record<string, BoardElement>

  // Actions
  setActiveTool: (tool: ToolType) => void
  setStrokeColor: (color: string) => void
  setStrokeWidth: (width: number) => void
  setSelectedId: (id: string | null) => void
  setSelectedIds: (ids: string[]) => void
  setCamera: (camera: Partial<Camera>) => void
  resetCamera: () => void

  addElement: (element: BoardElement) => void
  updateElement: (id: string, patch: Partial<BoardElement>) => void
  deleteElement: (id: string) => void
  deleteSelectedElements: (ids: string[]) => void
}

const DEFAULT_CAMERA: Camera = { x: 0, y: 0, zoom: 1 }

export const useWhiteboardStore = create<WhiteboardStore>((set) => ({
  activeTool: 'select',
  strokeColor: '#18181b',
  strokeWidth: 2,
  selectedId: null,
  selectedIds: [],
  camera: DEFAULT_CAMERA,
  elements: {},

  setActiveTool: (activeTool) => set({ activeTool }),
  setStrokeColor: (strokeColor) => set({ strokeColor }),
  setStrokeWidth: (strokeWidth) => set({ strokeWidth }),
  setSelectedId: (selectedId) =>
    set({
      selectedId,
      selectedIds: selectedId ? [selectedId] : [],
    }),
  setSelectedIds: (selectedIds) =>
    set({
      selectedIds,
      selectedId: selectedIds[0] ?? null,
    }),
  setCamera: (partial) =>
    set((state) => ({
      camera: { ...state.camera, ...partial },
    })),
  resetCamera: () => set({ camera: DEFAULT_CAMERA }),

  addElement: (element) =>
    set((state) => ({
      elements: { ...state.elements, [element.id]: element },
    })),
  updateElement: (id, patch) =>
    set((state) => {
      const existing = state.elements[id]
      if (!existing) return state
      return {
        elements: {
          ...state.elements,
          [id]: { ...existing, ...patch } as BoardElement,
        },
      }
    }),
  deleteElement: (id) =>
    set((state) => {
      const next = { ...state.elements }
      delete next[id]
      const remaining = state.selectedIds.filter((selected) => selected !== id)
      return {
        elements: next,
        selectedIds: remaining,
        selectedId: remaining[0] ?? null,
      }
    }),
  deleteSelectedElements: (ids) =>
    set((state) => {
      if (ids.length === 0) return state
      const idSet = new Set(ids)
      const next = { ...state.elements }
      for (const id of ids) {
        delete next[id]
      }
      const remaining = state.selectedIds.filter((selected) => !idSet.has(selected))
      return {
        elements: next,
        selectedIds: remaining,
        selectedId: remaining[0] ?? null,
      }
    }),
}))