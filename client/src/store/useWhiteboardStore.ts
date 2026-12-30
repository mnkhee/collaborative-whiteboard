import { create } from 'zustand'
import type { BoardElement, Camera, ToolType } from '../types/whiteboard'

type ElementsMap = Record<string, BoardElement>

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
  elements: ElementsMap

  // Undo / Redo stacks
  past: ElementsMap[]
  future: ElementsMap[]

  // Actions
  setActiveTool: (tool: ToolType) => void
  setStrokeColor: (color: string) => void
  setStrokeWidth: (width: number) => void
  setSelectedId: (id: string | null) => void
  setSelectedIds: (ids: string[]) => void
  setCamera: (camera: Partial<Camera>) => void
  resetCamera: () => void

  checkpointHistory: () => void
  addElement: (element: BoardElement, recordHistory?: boolean) => void
  updateElement: (id: string, patch: Partial<BoardElement>, recordHistory?: boolean) => void
  deleteElement: (id: string, recordHistory?: boolean) => void
  deleteSelectedElements: (ids: string[], recordHistory?: boolean) => void
  undo: () => void
  redo: () => void
  replaceElementsFromRemote: (elements: ElementsMap) => void
}

const DEFAULT_CAMERA: Camera = { x: 0, y: 0, zoom: 1 }
const MAX_HISTORY = 50

function cloneElements(elements: ElementsMap): ElementsMap {
  return structuredClone(elements)
}

function pushPast(past: ElementsMap[], snapshot: ElementsMap): ElementsMap[] {
  const next = [...past, cloneElements(snapshot)]
  return next.length > MAX_HISTORY ? next.slice(next.length - MAX_HISTORY) : next
}

function pruneSelection(selectedIds: string[], elements: ElementsMap): string[] {
  return selectedIds.filter((id) => Boolean(elements[id]) && !elements[id].isDeleted)
}

export const useWhiteboardStore = create<WhiteboardStore>((set) => ({
  activeTool: 'select',
  strokeColor: '#18181b',
  strokeWidth: 2,
  selectedId: null,
  selectedIds: [],
  camera: DEFAULT_CAMERA,
  elements: {},
  past: [],
  future: [],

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

  checkpointHistory: () =>
    set((state) => ({
      past: pushPast(state.past, state.elements),
      future: [],
    })),

  addElement: (element, recordHistory = true) =>
    set((state) => ({
      past: recordHistory ? pushPast(state.past, state.elements) : state.past,
      future: recordHistory ? [] : state.future,
      elements: { ...state.elements, [element.id]: element },
    })),

  updateElement: (id, patch, recordHistory = false) =>
    set((state) => {
      const existing = state.elements[id]
      if (!existing) return state
      return {
        past: recordHistory ? pushPast(state.past, state.elements) : state.past,
        future: recordHistory ? [] : state.future,
        elements: {
          ...state.elements,
          [id]: { ...existing, ...patch } as BoardElement,
        },
      }
    }),

  deleteElement: (id, recordHistory = true) =>
    set((state) => {
      if (!state.elements[id]) return state
      const next = { ...state.elements }
      delete next[id]
      const remaining = state.selectedIds.filter((selected) => selected !== id)
      return {
        past: recordHistory ? pushPast(state.past, state.elements) : state.past,
        future: recordHistory ? [] : state.future,
        elements: next,
        selectedIds: remaining,
        selectedId: remaining[0] ?? null,
      }
    }),

  deleteSelectedElements: (ids, recordHistory = true) =>
    set((state) => {
      if (ids.length === 0) return state
      const idSet = new Set(ids)
      const next = { ...state.elements }
      let changed = false
      for (const id of ids) {
        if (id in next) {
          delete next[id]
          changed = true
        }
      }
      if (!changed) return state
      const remaining = state.selectedIds.filter((selected) => !idSet.has(selected))
      return {
        past: recordHistory ? pushPast(state.past, state.elements) : state.past,
        future: recordHistory ? [] : state.future,
        elements: next,
        selectedIds: remaining,
        selectedId: remaining[0] ?? null,
      }
    }),

  undo: () =>
    set((state) => {
      if (state.past.length === 0) return state
      const previous = state.past[state.past.length - 1]
      const nextPast = state.past.slice(0, -1)
      const nextFuture = [cloneElements(state.elements), ...state.future].slice(0, MAX_HISTORY)
      const nextSelected = pruneSelection(state.selectedIds, previous)

      return {
        elements: cloneElements(previous),
        past: nextPast,
        future: nextFuture,
        selectedIds: nextSelected,
        selectedId: nextSelected[0] ?? null,
      }
    }),

  redo: () =>
    set((state) => {
      if (state.future.length === 0) return state
      const next = state.future[0]
      const nextFuture = state.future.slice(1)
      const nextPast = pushPast(state.past, state.elements)
      const nextSelected = pruneSelection(state.selectedIds, next)

      return {
        elements: cloneElements(next),
        past: nextPast,
        future: nextFuture,
        selectedIds: nextSelected,
        selectedId: nextSelected[0] ?? null,
      }
    }),

    replaceElementsFromRemote: (elements) =>
        set((state) => {
            const nextSelected = pruneSelection(state.selectedIds, elements)
            return {
            elements,
            selectedIds: nextSelected,
            selectedId: nextSelected[0] ?? null,
            }
    }),
}))