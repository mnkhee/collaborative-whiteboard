import { create } from 'zustand'
import type { Camera, ToolType } from '../types/whiteboard'

interface WhiteboardStore {
  // tool and style state
  activeTool: ToolType
  strokeColor: string
  strokeWidth: number

  // selection and viewport state
  selectedId: string | null
  camera: Camera

  // actions
  setActiveTool: (tool: ToolType) => void
  setStrokeColor: (color: string) => void
  setStrokeWidth: (width: number) => void
  setSelectedId: (id: string | null) => void
  setCamera: (camera: Partial<Camera>) => void
  resetCamera: () => void
}

const DEFAULT_CAMERA: Camera = { x: 0, y: 0, zoom: 1 }

export const useWhiteboardStore = create<WhiteboardStore>((set) => ({
  activeTool: 'select',
  strokeColor: '#18181b', // zinc-900
  strokeWidth: 2,
  selectedId: null,
  camera: DEFAULT_CAMERA,

  setActiveTool: (activeTool) => set({ activeTool }),
  setStrokeColor: (strokeColor) => set({ strokeColor }),
  setStrokeWidth: (strokeWidth) => set({ strokeWidth }),
  setSelectedId: (selectedId) => set({ selectedId }),
  setCamera: (partial) =>
    set((state) => ({
      camera: { ...state.camera, ...partial },
    })),
  resetCamera: () => set({ camera: DEFAULT_CAMERA }),
}))