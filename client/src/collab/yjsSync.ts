import * as Y from 'yjs'
import { IndexeddbPersistence } from 'y-indexeddb'
import { WebsocketProvider } from 'y-websocket'
import { useWhiteboardStore } from '../store/useWhiteboardStore'
import type { BoardElement } from '../types/whiteboard'

const LOCAL_ORIGIN = 'local-store'
const DEFAULT_WS_URL = 'ws://localhost:1234'

export interface CollabConnection {
  roomId: string
  doc: Y.Doc
  elementsMap: Y.Map<BoardElement>
  provider: WebsocketProvider
  destroy: () => void
}

let activeConnection: CollabConnection | null = null
let isApplyingRemote = false
let isSyncingToYjs = false
let unsubscribeStore: (() => void) | null = null

export function getRoomIdFromUrl(): string {
  const params = new URLSearchParams(window.location.search)
  const existing = params.get('room')?.trim()
  if (existing) return existing

  const generated = `board-${crypto.randomUUID().slice(0, 8)}`
  params.set('room', generated)
  const nextUrl = `${window.location.pathname}?${params.toString()}`
  window.history.replaceState({}, '', nextUrl)
  return generated
}

function elementsEqual(a: BoardElement | undefined, b: BoardElement | undefined): boolean {
  if (a === b) return true
  if (!a || !b) return false
  return JSON.stringify(a) === JSON.stringify(b)
}

function syncYMapToStore(elementsMap: Y.Map<BoardElement>) {
  const next: Record<string, BoardElement> = {}
  elementsMap.forEach((value, key) => {
    if (value && !value.isDeleted) {
      next[key] = structuredClone(value)
    }
  })

  isApplyingRemote = true
  try {
    useWhiteboardStore.setState({ elements: next })
  } finally {
    isApplyingRemote = false
  }
}

function syncStoreDiffToYMap(
  elementsMap: Y.Map<BoardElement>,
  prev: Record<string, BoardElement>,
  next: Record<string, BoardElement>
) {
  const doc = elementsMap.doc
  if (!doc) return

  isSyncingToYjs = true
  try {
    doc.transact(() => {
      for (const [id, el] of Object.entries(next)) {
        if (!elementsEqual(prev[id], el)) {
          elementsMap.set(id, structuredClone(el))
        }
      }
      for (const id of Object.keys(prev)) {
        if (!(id in next) && elementsMap.has(id)) {
          elementsMap.delete(id)
        }
      }
    }, LOCAL_ORIGIN)
  } finally {
    isSyncingToYjs = false
  }
}

export function initYjsSync(
  roomId = getRoomIdFromUrl(),
  wsUrl = import.meta.env.VITE_WS_URL || DEFAULT_WS_URL
): CollabConnection {
  if (activeConnection && activeConnection.roomId === roomId) {
    return activeConnection
  }
  destroyYjsSync()

  const doc = new Y.Doc()
  const elementsMap = doc.getMap<BoardElement>('elements')

  const indexeddb = new IndexeddbPersistence(`whiteboard-${roomId}`, doc)
  const provider = new WebsocketProvider(wsUrl, roomId, doc)

  indexeddb.on('synced', () => {
    syncYMapToStore(elementsMap)
  })

  const handleMapObserver = (_event: Y.YMapEvent<BoardElement>, transaction: Y.Transaction) => {
    if (transaction.origin === LOCAL_ORIGIN || isSyncingToYjs) return
    syncYMapToStore(elementsMap)
  }
  elementsMap.observe(handleMapObserver)

  // Seed Y.Map from any local elements already present when connecting
  const initialElements = useWhiteboardStore.getState().elements
  if (Object.keys(initialElements).length > 0 && elementsMap.size === 0) {
    syncStoreDiffToYMap(elementsMap, {}, initialElements)
  } else if (elementsMap.size > 0) {
    syncYMapToStore(elementsMap)
  }

  let prevElements = useWhiteboardStore.getState().elements
  unsubscribeStore = useWhiteboardStore.subscribe((state) => {
    if (isApplyingRemote) {
      prevElements = state.elements
      return
    }
    if (state.elements !== prevElements) {
      syncStoreDiffToYMap(elementsMap, prevElements, state.elements)
      prevElements = state.elements
    }
  })

  const destroy = () => {
    unsubscribeStore?.()
    unsubscribeStore = null
    elementsMap.unobserve(handleMapObserver)
    provider.destroy()
    indexeddb.destroy()
    doc.destroy()
    if (activeConnection?.roomId === roomId) {
      activeConnection = null
    }
  }

  activeConnection = { roomId, doc, elementsMap, provider, destroy }
  return activeConnection
}

export function destroyYjsSync() {
  activeConnection?.destroy()
  activeConnection = null
}