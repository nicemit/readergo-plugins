'use client'

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import type {
  EditorProps,
  NativeFileStream,
  NoteStorageCapability,
  PluginContext,
} from '@readergo/plugin-sdk'
import {
  ChevronLeft,
  ChevronRight,
  Crop as CropIcon,
  Download,
  FlipHorizontal2,
  FlipVertical2,
  Image as ImageIcon,
  ImagePlus,
  Info,
  Maximize,
  Maximize2,
  Minimize2,
  Redo2,
  RotateCcw,
  RotateCw,
  Save,
  Scan,
  Scaling,
  SlidersHorizontal,
  Undo2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import {
  applyCrop,
  applyFilterPreset,
  commitEdit,
  computeImageRenderPlan,
  createDefaultEditState,
  createEditHistory,
  flipState,
  hasEdits,
  orientedDimensions,
  redoEdit,
  resetAdjustments,
  rotateState,
  setResize,
  undoEdit,
  updateAdjustment,
  type CropRect,
  type ImageEditState,
  type ImageAdjustments,
} from './editorState'
import { applyAspectToCrop } from './cropMath'
import { CropOverlay } from './CropOverlay'
import {
  IMAGE_PANEL_ID,
  clearImagePanelState,
  publishImagePanelState,
  type ImagePanelState,
  type ImageToolId,
} from './panelStore'
import {
  IMAGE_FILE_ACCEPT,
  baseFileName,
  defaultExportMimeForFormat,
  exportExtensionForMime,
  exportFormatOption,
  formatBytes,
  formatLabel,
  imageFormatForFileName,
  imageMimeTypeForFileName,
  inPlaceSaveMimeForFormat,
  isSupportedImageFile,
  normalizedMimeType,
  sniffImageFormat,
  type ExportMimeType,
  type ImageFormat,
} from './types'
import {
  PREVIEW_MAX_DIMENSION,
  canvasToBlob,
  drawEditedImage,
} from './render'
import { IMAGE_VIEWER_CSS } from './styles'

const NATIVE_FILE_SOURCE = 'native-file'
const TITLE_FALLBACK = 'Image'
const ZOOM_MIN = 0.02
const ZOOM_MAX = 32
const FIT_PADDING = 28
const STAGE_FALLBACK_WIDTH = 800
const STAGE_FALLBACK_HEIGHT = 600

type ToolId = ImageToolId

type CurrentNote = NonNullable<EditorProps['currentNote']> & {
  metadata?: Record<string, unknown>
  folders?: Array<{ folderId?: string }>
}

type ImageSource = {
  kind: 'stream' | 'blob'
  url: string
  mimeType: string
}

type ActionStatus = {
  tone: 'success' | 'info' | 'error'
  message: string
} | null

let pluginContext: PluginContext | null = null
const contextListeners = new Set<() => void>()

export function setImagePluginContext(context: PluginContext | null) {
  pluginContext = context
  contextListeners.forEach((listener) => listener())
}

function onImageContext(listener: () => void): () => void {
  contextListeners.add(listener)
  return () => {
    contextListeners.delete(listener)
  }
}

function isNativeImage(note: CurrentNote | null | undefined): boolean {
  return note?.metadata?.source === NATIVE_FILE_SOURCE
}

function imageTitle(note: CurrentNote | null | undefined): string {
  const fileName =
    typeof note?.metadata?.fileName === 'string'
      ? note.metadata.fileName.trim()
      : ''
  if (fileName) return fileName
  const title = typeof note?.title === 'string' ? note.title.trim() : ''
  return title || TITLE_FALLBACK
}

function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min
  return Math.min(max, Math.max(min, value))
}

function clampZoom(zoom: number): number {
  return clampNumber(zoom, ZOOM_MIN, ZOOM_MAX)
}

function clampPan(
  x: number,
  y: number,
  zoom: number,
  logicalWidth: number,
  logicalHeight: number,
  stageWidth: number,
  stageHeight: number,
): { x: number; y: number } {
  const displayWidth = logicalWidth * zoom
  const displayHeight = logicalHeight * zoom
  const maxX = displayWidth > stageWidth ? (displayWidth - stageWidth) / 2 : 0
  const maxY =
    displayHeight > stageHeight ? (displayHeight - stageHeight) / 2 : 0
  return {
    x: clampNumber(x, -maxX, maxX),
    y: clampNumber(y, -maxY, maxY),
  }
}

function safeDisplayFormat(
  headerFormat: ImageFormat | null,
  fileName: string,
): ImageFormat | null {
  return headerFormat ?? imageFormatForFileName(fileName)
}

export function ImageDocumentEditor(props: EditorProps) {
  const note = props.currentNote as CurrentNote | null | undefined
  const readOnly = Boolean(props.readOnly)
  const title = imageTitle(note)
  const native = isNativeImage(note)
  const noteId = note?.id || null
  const loadKey = noteId ? `${noteId}:${native ? 'native' : 'empty'}` : null

  const rootRef = useRef<HTMLDivElement | null>(null)
  const stageRef = useRef<HTMLDivElement | null>(null)
  const imgRef = useRef<HTMLImageElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const streamRef = useRef<NativeFileStream | null>(null)
  const blobUrlRef = useRef<string | null>(null)
  const loadedIdRef = useRef<string | null>(null)
  const forceBytesLoadRef = useRef<string | null>(null)
  const fallbackTriedRef = useRef<string | null>(null)
  const noteRef = useRef(note)
  noteRef.current = note
  const titleRef = useRef(title)
  titleRef.current = title
  const loadKeyRef = useRef(loadKey)
  loadKeyRef.current = loadKey

  const [source, setSource] = useState<ImageSource | null>(null)
  const [headerFormat, setHeaderFormat] = useState<ImageFormat | null>(null)
  const [fileSize, setFileSize] = useState(0)
  const [mimeType, setMimeType] = useState('')
  const [dimensions, setDimensions] = useState<{
    width: number
    height: number
  } | null>(null)
  const [imageVersion, setImageVersion] = useState(0)
  const [loading, setLoading] = useState(false)
  const [loadingLabel, setLoadingLabel] = useState('Opening image')
  const [error, setError] = useState<string | null>(null)
  const [actionStatus, setActionStatus] = useState<ActionStatus>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [loadNonce, setLoadNonce] = useState(0)
  const [canWriteNative, setCanWriteNative] = useState(false)
  const [canStoreNative, setCanStoreNative] = useState(false)
  const [siblings, setSiblings] = useState<
    Array<{ id: string; title: string }>
  >([])

  const [history, setHistory] = useState(() => createEditHistory())
  const editState = history.present
  const dirty = hasEdits(editState)
  const [activeTool, setActiveTool] = useState<ToolId | null>(null)
  const [cropDraft, setCropDraft] = useState<CropRect | null>(null)
  const [cropAspect, setCropAspect] = useState<number | null>(null)

  const [zoomMode, setZoomMode] = useState<'fit' | 'manual'>('fit')
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [panning, setPanning] = useState(false)
  const panRef = useRef<{
    pointerId: number
    startX: number
    startY: number
    startPan: { x: number; y: number }
  } | null>(null)
  const [stageSize, setStageSize] = useState({ width: 0, height: 0 })
  const [isFullscreen, setIsFullscreen] = useState(false)

  const [exportFormat, setExportFormat] = useState<ExportMimeType>('image/png')
  const [exportQuality, setExportQuality] = useState(92)
  const [exportBaseName, setExportBaseName] = useState(() =>
    baseFileName(title),
  )
  const [busyAction, setBusyAction] = useState<string | null>(null)

  const displayFormat = safeDisplayFormat(headerFormat, title)
  const cropMode = activeTool === 'crop'

  const disposeStream = useCallback(() => {
    const stream = streamRef.current
    streamRef.current = null
    try {
      stream?.dispose()
    } catch {
      // Ignore provider cleanup failures on unmount/switch.
    }
  }, [])

  const releaseBlobSource = useCallback(() => {
    const url = blobUrlRef.current
    blobUrlRef.current = null
    if (url) URL.revokeObjectURL(url)
  }, [])

  useEffect(() => {
    return () => {
      disposeStream()
      releaseBlobSource()
    }
  }, [disposeStream, releaseBlobSource])

  const showImageBytes = useCallback(
    (bytes: ArrayBuffer, displayName: string) => {
      const mime = imageMimeTypeForFileName(displayName)
      let detected: ImageFormat | null = null
      try {
        detected = sniffImageFormat(
          new Uint8Array(bytes, 0, Math.min(bytes.byteLength, 2048)),
        )
      } catch {
        detected = null
      }
      disposeStream()
      releaseBlobSource()
      const blob = new Blob([bytes], { type: mime })
      const url = URL.createObjectURL(blob)
      blobUrlRef.current = url
      setHeaderFormat(detected ?? imageFormatForFileName(displayName))
      setFileSize(bytes.byteLength)
      setMimeType(mime)
      setDimensions(null)
      setImageVersion(0)
      setSource({ kind: 'blob', url, mimeType: mime })
      setLoading(true)
      setLoadingLabel('Opening image')
      setError(null)
    },
    [disposeStream, releaseBlobSource],
  )

  // Load the current native image. Native streams are preferred; providers
  // without streaming or a stream that fails before display fall back to bytes.
  useEffect(() => {
    const id = noteId
    const currentKey = loadKey
    if (!id || !currentKey) return
    if (loadedIdRef.current === currentKey) return

    const currentNative = currentKey.endsWith(':native')
    let cancelled = false
    let attempts = 0
    let contextTries = 0
    let retryTimer: number | null = null

    disposeStream()
    releaseBlobSource()
    setSource(null)
    setDimensions(null)
    setHeaderFormat(null)
    setFileSize(0)
    setMimeType('')
    setError(null)
    setHistory(createEditHistory())
    setCropDraft(null)
    setCropAspect(null)
    setActiveTool((current) => (current === 'crop' ? null : current))
    setImageVersion(0)

    if (!currentNative) {
      setLoading(false)
      setCanWriteNative(false)
      loadedIdRef.current = currentKey
      return
    }
    setLoading(true)
    setLoadingLabel('Opening image')

    const clearRetry = () => {
      if (retryTimer !== null) {
        window.clearTimeout(retryTimer)
        retryTimer = null
      }
    }
    const schedule = (fn: () => Promise<void>, delay: number) => {
      if (cancelled || retryTimer !== null) return
      retryTimer = window.setTimeout(() => {
        retryTimer = null
        if (!cancelled) void fn()
      }, delay)
    }
    const fail = (message: string) => {
      setLoading(false)
      setError(message)
      loadedIdRef.current = currentKey
    }

    const open = async () => {
      if (cancelled || loadedIdRef.current === currentKey) return
      if (!pluginContext) {
        contextTries += 1
        if (contextTries > 50) {
          fail('The image viewer did not start. Reload this document.')
          return
        }
        schedule(open, 150)
        return
      }
      try {
        const storage =
          await pluginContext.getCapability<NoteStorageCapability>(
            'document-storage',
          )
        if (cancelled) return
        setCanWriteNative(typeof storage?.writeBytes === 'function')
        const support =
          typeof storage?.nativeFileSupport === 'function'
            ? storage.nativeFileSupport()
            : storage?.createNativeFile
              ? { maxBytes: 80 * 1024 * 1024, chunkBytes: 2 * 1024 * 1024 }
              : null
        setCanStoreNative(Boolean(support))

        const skipStream = forceBytesLoadRef.current === currentKey
        if (!skipStream && typeof storage?.openNativeStream === 'function') {
          let stream: NativeFileStream | null = null
          try {
            stream = await storage.openNativeStream(id)
          } catch {
            stream = null
          }
          if (cancelled) {
            try {
              stream?.dispose()
            } catch {
              // Ignore.
            }
            return
          }
          if (stream?.url) {
            disposeStream()
            releaseBlobSource()
            streamRef.current = stream
            fallbackTriedRef.current = null
            const mime =
              stream.mimeType || imageMimeTypeForFileName(titleRef.current)
            setFileSize(
              typeof stream.size === 'number' && stream.size >= 0
                ? stream.size
                : 0,
            )
            setMimeType(mime)
            setDimensions(null)
            setImageVersion(0)
            setLoading(true)
            setLoadingLabel('Opening image')
            setError(null)
            setSource({ kind: 'stream', url: stream.url, mimeType: mime })
            loadedIdRef.current = currentKey

            // Sniff a bounded prefix for the header badge and info panel.
            void (async () => {
              try {
                let head: Uint8Array | ArrayBuffer | null = null
                if (
                  typeof stream!.readRange === 'function' &&
                  typeof stream!.size === 'number' &&
                  stream!.size > 0
                ) {
                  head = await stream!.readRange(
                    0,
                    Math.min(512, stream!.size),
                  )
                } else if (typeof stream!.readMetadataBytes === 'function') {
                  head = await stream!.readMetadataBytes()
                }
                if (cancelled || streamRef.current !== stream || !head) return
                const bytes =
                  head instanceof Uint8Array ? head : new Uint8Array(head)
                const detected = sniffImageFormat(bytes)
                if (detected) setHeaderFormat(detected)
              } catch {
                // Format sniffing is optional; image decode still decides.
              }
            })()
            return
          }
          if (stream) {
            try {
              stream.dispose()
            } catch {
              // Ignore.
            }
          }
        }

        try {
          const bytes = await storage?.readBytes?.(id)
          if (cancelled) return
          if (bytes && bytes.byteLength > 0) {
            loadedIdRef.current = currentKey
            showImageBytes(bytes, titleRef.current)
            return
          }
          attempts += 1
          if (attempts < 40) {
            schedule(open, 250)
            return
          }
          fail('Could not read this image file.')
        } catch (err) {
          if (cancelled) return
          attempts += 1
          if (attempts < 40) {
            schedule(open, 250)
            return
          }
          fail(err instanceof Error ? err.message : String(err))
        }
      } catch (err) {
        if (cancelled) return
        attempts += 1
        if (attempts < 40) {
          schedule(open, 250)
          return
        }
        fail(err instanceof Error ? err.message : String(err))
      }
    }

    void open()
    const stop = onImageContext(() => {
      if (!cancelled && loadedIdRef.current !== currentKey) void open()
    })
    return () => {
      cancelled = true
      clearRetry()
      stop()
      disposeStream()
      releaseBlobSource()
    }
  }, [
    disposeStream,
    loadKey,
    loadNonce,
    noteId,
    releaseBlobSource,
    showImageBytes,
  ])

  // Sibling images in this space power previous/next navigation.
  useEffect(() => {
    if (!noteId) return
    let cancelled = false
    let timer: number | null = null
    let tries = 0
    const loadSiblings = async () => {
      if (cancelled) return
      if (!pluginContext) {
        tries += 1
        if (tries > 30) return
        timer = window.setTimeout(() => {
          timer = null
          void loadSiblings()
        }, 150)
        return
      }
      try {
        const storage =
          await pluginContext.getCapability<NoteStorageCapability>(
            'document-storage',
          )
        if (cancelled || typeof storage?.list !== 'function') return
        const docs = await storage.list()
        if (cancelled || !Array.isArray(docs)) return
        const images = docs
          .filter((doc) => doc && doc.id && doc.type === 'image')
          .map((doc) => ({
            id: doc.id,
            title:
              (typeof doc.metadata?.fileName === 'string' &&
                doc.metadata.fileName.trim()) ||
              doc.title ||
              'Image',
          }))
          .sort((a, b) =>
            a.title.localeCompare(b.title, undefined, {
              numeric: true,
              sensitivity: 'base',
            }),
          )
        setSiblings(images)
      } catch {
        // Navigation is optional; viewing still works without a list.
      }
    }
    void loadSiblings()
    return () => {
      cancelled = true
      if (timer !== null) window.clearTimeout(timer)
    }
  }, [noteId, loadNonce])

  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return
    const measure = () => {
      const width =
        stage.clientWidth || stage.getBoundingClientRect().width || 0
      const height =
        stage.clientHeight || stage.getBoundingClientRect().height || 0
      setStageSize((previous) =>
        previous.width === width && previous.height === height
          ? previous
          : { width, height },
      )
    }
    measure()
    let observer: ResizeObserver | null = null
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(measure)
      observer.observe(stage)
    }
    window.addEventListener('resize', measure)
    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [])

  useEffect(() => {
    const onChange = () => {
      setIsFullscreen(
        Boolean(document.fullscreenElement) &&
          document.fullscreenElement === rootRef.current,
      )
    }
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])

  useEffect(() => {
    setActionStatus(null)
  }, [noteId])

  useEffect(() => {
    setExportBaseName(baseFileName(title))
  }, [title, noteId])

  useEffect(() => {
    if (!displayFormat) return
    setExportFormat(defaultExportMimeForFormat(displayFormat))
  }, [displayFormat, noteId])

  useEffect(() => {
    if (!actionStatus || actionStatus.tone === 'error') return
    const timer = window.setTimeout(() => setActionStatus(null), 4200)
    return () => window.clearTimeout(timer)
  }, [actionStatus])

  const notifyRef = useRef(props.onUnsavedChangesChange)
  notifyRef.current = props.onUnsavedChangesChange
  useEffect(() => {
    notifyRef.current?.(dirty && !readOnly)
  }, [dirty, readOnly])
  useEffect(() => {
    return () => {
      notifyRef.current?.(false)
    }
  }, [])

  const updateEdit = useCallback(
    (
      updater: (state: ImageEditState) => ImageEditState,
      options?: { coalesceKey?: string },
    ) => {
      setHistory((current) =>
        commitEdit(current, updater(current.present), options),
      )
    },
    [],
  )

  const handleUndo = useCallback(() => {
    if (activeTool === 'crop') {
      setCropDraft(null)
      setCropAspect(null)
      setActiveTool(null)
    }
    setHistory((current) => undoEdit(current))
    setPan({ x: 0, y: 0 })
  }, [activeTool])

  const handleRedo = useCallback(() => {
    if (activeTool === 'crop') {
      setCropDraft(null)
      setCropAspect(null)
      setActiveTool(null)
    }
    setHistory((current) => redoEdit(current))
    setPan({ x: 0, y: 0 })
  }, [activeTool])

  const handleResetAll = useCallback(() => {
    if (readOnly) return
    setHistory((current) => commitEdit(current, createDefaultEditState()))
    if (activeTool === 'crop') {
      setCropDraft({ x: 0, y: 0, width: 1, height: 1 })
      setCropAspect(null)
    }
    setPan({ x: 0, y: 0 })
  }, [activeTool, readOnly])

  const cancelCrop = useCallback(() => {
    setCropDraft(null)
    setCropAspect(null)
    setActiveTool((current) => (current === 'crop' ? null : current))
  }, [])

  const openTool = useCallback(
    (tool: ToolId) => {
      if (readOnly && tool !== 'info' && tool !== 'export') return
      if (activeTool === tool) {
        if (tool === 'crop') cancelCrop()
        else setActiveTool(null)
        return
      }
      if (activeTool === 'crop') {
        setCropDraft(null)
        setCropAspect(null)
      }
      setActiveTool(tool)
      if (pluginContext) {
        void pluginContext.executeCommand('readergo.workbench.openRightPanel', {
          panelId: IMAGE_PANEL_ID,
        })
      }
      if (tool === 'crop') {
        setCropAspect(null)
        setCropDraft(
          editState.crop
            ? { ...editState.crop }
            : { x: 0, y: 0, width: 1, height: 1 },
        )
      }
    },
    [activeTool, cancelCrop, editState.crop, readOnly],
  )

  const handleImageLoad = useCallback(() => {
    const img = imgRef.current
    if (!img) return
    const width = img.naturalWidth || img.width || 1
    const height = img.naturalHeight || img.height || 1
    setDimensions({ width, height })
    setImageVersion((value) => value + 1)
    setLoading(false)
    setError(null)
    setZoomMode('fit')
    setZoom(1)
    setPan({ x: 0, y: 0 })
  }, [])

  const handleImageError = useCallback(() => {
    const key = loadKeyRef.current
    if (!key) return
    const hadStream = streamRef.current !== null
    if (hadStream && fallbackTriedRef.current !== key) {
      fallbackTriedRef.current = key
      forceBytesLoadRef.current = key
      loadedIdRef.current = null
      disposeStream()
      releaseBlobSource()
      setSource(null)
      setDimensions(null)
      setHeaderFormat(null)
      setFileSize(0)
      setMimeType('')
      setLoading(true)
      setLoadingLabel('Opening image')
      setError(null)
      setLoadNonce((value) => value + 1)
      return
    }
    setLoading(false)
    setError(
      hadStream
        ? 'Streaming stopped. Retry to open this image again.'
        : 'Could not open this image file.',
    )
    loadedIdRef.current = key
  }, [disposeStream, releaseBlobSource])

  const handleRetry = useCallback(() => {
    loadedIdRef.current = null
    forceBytesLoadRef.current = null
    fallbackTriedRef.current = null
    disposeStream()
    releaseBlobSource()
    setSource(null)
    setDimensions(null)
    setHeaderFormat(null)
    setFileSize(0)
    setMimeType('')
    setError(null)
    setHistory(createEditHistory())
    setCropDraft(null)
    setCropAspect(null)
    setActiveTool((current) => (current === 'crop' ? null : current))
    setImageVersion(0)
    if (native) {
      setLoading(true)
      setLoadingLabel('Opening image')
    }
    setLoadNonce((value) => value + 1)
  }, [disposeStream, native, releaseBlobSource])

  const orientedDims = useMemo(
    () =>
      dimensions
        ? orientedDimensions(dimensions.width, dimensions.height, editState.rotation)
        : null,
    [dimensions, editState.rotation],
  )

  const outputPlan = useMemo(
    () =>
      dimensions
        ? computeImageRenderPlan(dimensions.width, dimensions.height, editState)
        : null,
    [dimensions, editState],
  )

  const previewPlan = useMemo(
    () =>
      dimensions
        ? computeImageRenderPlan(dimensions.width, dimensions.height, editState, {
            maxDimension: PREVIEW_MAX_DIMENSION,
            ignoreCrop: cropMode,
            ignoreResize: cropMode,
          })
        : null,
    [cropMode, dimensions, editState],
  )

  const showCanvas = dirty

  useEffect(() => {
    if (!showCanvas || !dimensions || !source) return
    const frame = window.requestAnimationFrame(() => {
      const img = imgRef.current
      const canvas = canvasRef.current
      if (!img || !canvas) return
      try {
        drawEditedImage(
          canvas,
          img,
          dimensions.width,
          dimensions.height,
          editState,
          {
            maxDimension: PREVIEW_MAX_DIMENSION,
            ignoreCrop: cropMode,
            ignoreResize: cropMode,
          },
        )
      } catch {
        // A failed preview draw should not replace the viewer with an error.
      }
    })
    return () => window.cancelAnimationFrame(frame)
  }, [cropMode, dimensions, editState, imageVersion, showCanvas, source])

  const resizeBasePlan = useMemo(
    () =>
      dimensions
        ? computeImageRenderPlan(dimensions.width, dimensions.height, {
            ...editState,
            resize: null,
          })
        : null,
    [dimensions, editState],
  )

  const logicalWidth = previewPlan?.logicalWidth ?? 1
  const logicalHeight = previewPlan?.logicalHeight ?? 1
  const stageWidth =
    stageSize.width > 0 ? stageSize.width : STAGE_FALLBACK_WIDTH
  const stageHeight =
    stageSize.height > 0 ? stageSize.height : STAGE_FALLBACK_HEIGHT
  const fitZoom = useMemo(() => {
    if (!previewPlan) return 1
    const availableWidth = Math.max(40, stageWidth - FIT_PADDING * 2)
    const availableHeight = Math.max(40, stageHeight - FIT_PADDING * 2)
    return clampZoom(
      Math.min(1, availableWidth / logicalWidth, availableHeight / logicalHeight),
    )
  }, [logicalHeight, logicalWidth, previewPlan, stageHeight, stageWidth])
  const effectiveZoom = zoomMode === 'fit' ? fitZoom : zoom
  const displayWidth = logicalWidth * effectiveZoom
  const displayHeight = logicalHeight * effectiveZoom
  const imageBounds =
    previewPlan && source
      ? {
          left: stageWidth / 2 - displayWidth / 2 + pan.x,
          top: stageHeight / 2 - displayHeight / 2 + pan.y,
          width: displayWidth,
          height: displayHeight,
        }
      : null

  useEffect(() => {
    if (!previewPlan) return
    setPan((previous) => {
      const next = clampPan(
        previous.x,
        previous.y,
        effectiveZoom,
        logicalWidth,
        logicalHeight,
        stageWidth,
        stageHeight,
      )
      return next.x === previous.x && next.y === previous.y ? previous : next
    })
  }, [
    effectiveZoom,
    logicalHeight,
    logicalWidth,
    previewPlan,
    stageHeight,
    stageWidth,
  ])

  const applyZoom = useCallback(
    (nextZoom: number, anchor?: { x: number; y: number }) => {
      if (!previewPlan) return
      const clamped = clampZoom(nextZoom)
      if (anchor && stageSize.width > 0 && stageSize.height > 0) {
        const current = effectiveZoom
        const relativeX = anchor.x - stageWidth / 2
        const relativeY = anchor.y - stageHeight / 2
        const imageX = (relativeX - pan.x) / current
        const imageY = (relativeY - pan.y) / current
        const nextPan = clampPan(
          relativeX - imageX * clamped,
          relativeY - imageY * clamped,
          clamped,
          logicalWidth,
          logicalHeight,
          stageWidth,
          stageHeight,
        )
        setPan(nextPan)
      } else {
        setPan((previous) =>
          clampPan(
            previous.x,
            previous.y,
            clamped,
            logicalWidth,
            logicalHeight,
            stageWidth,
            stageHeight,
          ),
        )
      }
      setZoomMode('manual')
      setZoom(clamped)
    },
    [
      effectiveZoom,
      logicalHeight,
      logicalWidth,
      pan.x,
      pan.y,
      previewPlan,
      stageHeight,
      stageSize.height,
      stageSize.width,
      stageWidth,
    ],
  )

  const zoomIn = useCallback(() => {
    applyZoom(effectiveZoom * 1.25)
  }, [applyZoom, effectiveZoom])

  const zoomOut = useCallback(() => {
    applyZoom(effectiveZoom / 1.25)
  }, [applyZoom, effectiveZoom])

  const fitView = useCallback(() => {
    setZoomMode('fit')
    setZoom(1)
    setPan({ x: 0, y: 0 })
  }, [])

  const actualSize = useCallback(() => {
    setZoomMode('manual')
    setZoom(1)
    setPan({ x: 0, y: 0 })
  }, [])

  const toggleFitActual = useCallback(() => {
    if (zoomMode === 'fit') {
      if (fitZoom >= 0.999) applyZoom(2)
      else actualSize()
    } else {
      fitView()
    }
  }, [actualSize, applyZoom, fitView, fitZoom, zoomMode])

  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return
    const onWheel = (event: WheelEvent) => {
      if (!previewPlan) return
      event.preventDefault()
      const rect = stage.getBoundingClientRect()
      const anchor =
        rect.width > 0 && rect.height > 0
          ? { x: event.clientX - rect.left, y: event.clientY - rect.top }
          : undefined
      const factor = Math.exp(-event.deltaY * 0.0015)
      applyZoom(effectiveZoom * factor, anchor)
    }
    stage.addEventListener('wheel', onWheel, { passive: false })
    return () => stage.removeEventListener('wheel', onWheel)
  }, [applyZoom, effectiveZoom, previewPlan])

  const canPan =
    Boolean(previewPlan && source) &&
    activeTool !== 'crop' &&
    (displayWidth > stageWidth + 1 || displayHeight > stageHeight + 1)

  const handleStagePointerDown = (
    event: React.PointerEvent<HTMLDivElement>,
  ) => {
    if (!canPan || event.button !== 0) return
    const stage = stageRef.current
    if (!stage) return
    event.preventDefault()
    try {
      stage.setPointerCapture(event.pointerId)
    } catch {
      // Pointer capture is not available in every environment.
    }
    panRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startPan: pan,
    }
    setPanning(true)
  }

  const handleStagePointerMove = (
    event: React.PointerEvent<HTMLDivElement>,
  ) => {
    const drag = panRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    const next = clampPan(
      drag.startPan.x + (event.clientX - drag.startX),
      drag.startPan.y + (event.clientY - drag.startY),
      effectiveZoom,
      logicalWidth,
      logicalHeight,
      stageWidth,
      stageHeight,
    )
    setPan(next)
  }

  const endPan = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = panRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    panRef.current = null
    setPanning(false)
    const stage = stageRef.current
    if (stage) {
      try {
        stage.releasePointerCapture(event.pointerId)
      } catch {
        // Already released.
      }
    }
  }

  const toggleFullscreen = useCallback(async () => {
    const node = rootRef.current
    if (!node) return
    try {
      if (!document.fullscreenElement) {
        await node.requestFullscreen?.()
      } else {
        await document.exitFullscreen?.()
      }
    } catch {
      // Fullscreen may be blocked by the browser or embedding frame.
    }
  }, [])

  const handleAdjust = useCallback(
    (key: keyof ImageAdjustments, value: number) => {
      if (readOnly) return
      updateEdit((state) => updateAdjustment(state, key, value), {
        coalesceKey: `adjust:${key}`,
      })
    },
    [readOnly, updateEdit],
  )

  const handlePreset = useCallback(
    (presetId: string) => {
      if (readOnly) return
      updateEdit((state) => applyFilterPreset(state, presetId))
    },
    [readOnly, updateEdit],
  )

  const handleResetAdjustments = useCallback(() => {
    if (readOnly) return
    updateEdit((state) => resetAdjustments(state))
  }, [readOnly, updateEdit])

  const handleRotate = useCallback(
    (direction: 'cw' | 'ccw') => {
      if (readOnly || activeTool === 'crop') return
      updateEdit((state) => rotateState(state, direction))
      setPan({ x: 0, y: 0 })
    },
    [activeTool, readOnly, updateEdit],
  )

  const handleFlip = useCallback(
    (axis: 'horizontal' | 'vertical') => {
      if (readOnly || activeTool === 'crop') return
      updateEdit((state) => flipState(state, axis))
      setPan({ x: 0, y: 0 })
    },
    [activeTool, readOnly, updateEdit],
  )

  const handleCropAspect = useCallback(
    (aspect: number | null) => {
      setCropAspect(aspect)
      if (aspect !== null && cropDraft && orientedDims) {
        setCropDraft(
          applyAspectToCrop(
            cropDraft,
            aspect,
            orientedDims.width,
            orientedDims.height,
          ),
        )
      }
    },
    [cropDraft, orientedDims],
  )

  const handleCropSelectFull = useCallback(() => {
    if (!orientedDims) return
    setCropDraft(
      cropAspect !== null
        ? applyAspectToCrop(
            { x: 0, y: 0, width: 1, height: 1 },
            cropAspect,
            orientedDims.width,
            orientedDims.height,
          )
        : { x: 0, y: 0, width: 1, height: 1 },
    )
  }, [cropAspect, orientedDims])

  const handleCropRemove = useCallback(() => {
    if (readOnly) return
    updateEdit((state) => applyCrop(state, null))
    setCropDraft(null)
    setCropAspect(null)
    setActiveTool(null)
    setPan({ x: 0, y: 0 })
  }, [readOnly, updateEdit])

  const handleCropApply = useCallback(() => {
    if (readOnly || !cropDraft) return
    updateEdit((state) => applyCrop(state, cropDraft))
    setCropDraft(null)
    setCropAspect(null)
    setActiveTool(null)
    setPan({ x: 0, y: 0 })
  }, [cropDraft, readOnly, updateEdit])

  const handleApplyResize = useCallback(
    (width: number, height: number) => {
      if (readOnly || !dimensions) return
      updateEdit((state) => {
        const base = computeImageRenderPlan(dimensions.width, dimensions.height, {
          ...state,
          resize: null,
        })
        if (width === base.logicalWidth && height === base.logicalHeight) {
          return setResize(state, null)
        }
        return setResize(state, { width, height })
      })
      setPan({ x: 0, y: 0 })
    },
    [dimensions, readOnly, updateEdit],
  )

  const handleResetResize = useCallback(() => {
    if (readOnly) return
    updateEdit((state) => setResize(state, null))
    setPan({ x: 0, y: 0 })
  }, [readOnly, updateEdit])

  const siblingsIndex = useMemo(
    () => siblings.findIndex((item) => item.id === noteId),
    [noteId, siblings],
  )
  const goSibling = useCallback(
    (offset: number) => {
      if (!pluginContext || siblings.length < 2 || siblingsIndex < 0) return
      const target = siblings[siblingsIndex + offset]
      if (!target) return
      void pluginContext.executeCommand('document.open', { id: target.id })
    },
    [siblings, siblingsIndex],
  )

  const processFile = async (file: File) => {
    if (readOnly) return
    if (!pluginContext) {
      setActionStatus({
        tone: 'error',
        message: 'The image viewer is still starting. Try again in a moment.',
      })
      return
    }
    if (!isSupportedImageFile(file)) {
      setActionStatus({
        tone: 'error',
        message: `"${file.name}" is not a supported image file.`,
      })
      return
    }
    const folderId = noteRef.current?.folders?.[0]?.folderId || null
    try {
      const can = (await pluginContext.executeCommand(
        'document.canImportNative',
        { type: 'image' },
      )) as { supported?: boolean; reason?: string; maxBytes?: number } | null
      if (!can?.supported) {
        setActionStatus({
          tone: 'error',
          message:
            can?.reason ||
            'This space cannot store image files. Switch to a folder or runtime space.',
        })
        return
      }
      if (can.maxBytes && file.size > can.maxBytes) {
        setActionStatus({
          tone: 'error',
          message: `${file.name} is too large for this space.`,
        })
        return
      }

      setActionStatus(null)
      setError(null)
      setLoading(true)
      setLoadingLabel(`Importing ${file.name}`)

      const created = (await pluginContext.executeCommand(
        'document.importNative',
        {
          type: 'image',
          fileName: file.name,
          file,
          folderId,
          // Convert an empty/non-native image document in place. A real image
          // opens as a new document so import never overwrites it.
          id: native ? undefined : noteRef.current?.id,
        },
      )) as CurrentNote | null
      if (!created?.id) {
        throw new Error('This space could not save the image file.')
      }
      const createdFileName =
        typeof created.metadata?.fileName === 'string'
          ? created.metadata.fileName
          : file.name

      if (created.id === noteRef.current?.id) {
        loadedIdRef.current = `${created.id}:native`
        forceBytesLoadRef.current = null
        fallbackTriedRef.current = null
        disposeStream()
        releaseBlobSource()
        let detected: ImageFormat | null = null
        try {
          detected = sniffImageFormat(
            new Uint8Array(await file.slice(0, 2048).arrayBuffer()),
          )
        } catch {
          detected = null
        }
        const mime =
          normalizedMimeType(file.type) && file.type.startsWith('image/')
            ? file.type
            : imageMimeTypeForFileName(createdFileName)
        const url = URL.createObjectURL(
          new Blob([file], { type: mime }),
        )
        blobUrlRef.current = url
        setCanWriteNative(true)
        setCanStoreNative(true)
        setHeaderFormat(detected ?? imageFormatForFileName(createdFileName))
        setFileSize(file.size)
        setMimeType(mime)
        setDimensions(null)
        setImageVersion(0)
        setHistory(createEditHistory())
        setCropDraft(null)
        setCropAspect(null)
        setActiveTool((current) => (current === 'crop' ? null : current))
        setExportBaseName(baseFileName(createdFileName))
        setSource({ kind: 'blob', url, mimeType: mime })
        setLoading(true)
        setLoadingLabel('Opening image')
        setError(null)
      } else {
        setLoadingLabel('Opening image')
      }
      await pluginContext.executeCommand('document.open', {
        id: created.id,
      })
      if (created.id !== noteRef.current?.id) setLoading(false)
    } catch (err) {
      setLoading(false)
      setActionStatus({
        tone: 'error',
        message: err instanceof Error ? err.message : String(err),
      })
    }
  }

  const onPickFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file) await processFile(file)
  }

  const handleDrop = async (event: React.DragEvent) => {
    event.preventDefault()
    setIsDragging(false)
    if (readOnly) return
    const file = event.dataTransfer.files?.[0]
    if (file) await processFile(file)
  }

  const renderBlob = useCallback(
    async (
      mime: ExportMimeType,
      quality: number,
    ): Promise<Blob> => {
      const img = imgRef.current
      if (!img || !dimensions) {
        throw new Error('The image is not ready yet.')
      }
      const canvas = document.createElement('canvas')
      drawEditedImage(
        canvas,
        img,
        dimensions.width,
        dimensions.height,
        editState,
        {
          maxDimension: 0,
          background: mime === 'image/jpeg' ? '#ffffff' : null,
        },
      )
      const blob = await canvasToBlob(
        canvas,
        mime,
        mime === 'image/png' ? undefined : clampNumber(quality, 1, 100) / 100,
      )
      const actual = normalizedMimeType(blob.type)
      if (actual && actual !== mime) {
        throw new Error(
          `This browser cannot encode ${exportFormatOption(mime).label} images.`,
        )
      }
      return blob
    },
    [dimensions, editState],
  )

  const saveMime = /\.apng$/i.test(title)
    ? null
    : inPlaceSaveMimeForFormat(displayFormat)
  const canSave = Boolean(
    !readOnly &&
      native &&
      noteId &&
      dirty &&
      canWriteNative &&
      saveMime &&
      busyAction === null,
  )
  const saveHint = readOnly
    ? 'Read-only view'
    : !native
      ? 'Import an image first'
      : !canWriteNative
        ? 'This space cannot overwrite files'
        : saveMime === null
          ? 'This format saves as a PNG copy from Export'
          : !dirty
            ? 'No edits to save'
            : 'Save changes (Ctrl+S)'

  const handleSave = useCallback(async () => {
    if (
      !pluginContext ||
      !noteId ||
      !native ||
      readOnly ||
      !dimensions ||
      !canWriteNative ||
      !saveMime ||
      busyAction !== null
    ) {
      return
    }
    setBusyAction('save')
    setActionStatus(null)
    try {
      const blob = await renderBlob(saveMime, 92)
      const bytes = await blob.arrayBuffer()
      const storage =
        await pluginContext.getCapability<NoteStorageCapability>(
          'document-storage',
        )
      if (typeof storage?.writeBytes !== 'function') {
        throw new Error('This space cannot overwrite image files.')
      }
      await storage.writeBytes(noteId, bytes)
      setHistory(createEditHistory())
      setCropDraft(null)
      setCropAspect(null)
      setActiveTool((current) => (current === 'crop' ? null : current))
      loadedIdRef.current = null
      forceBytesLoadRef.current = null
      fallbackTriedRef.current = null
      disposeStream()
      releaseBlobSource()
      setSource(null)
      setDimensions(null)
      setImageVersion(0)
      setLoading(true)
      setLoadingLabel('Reloading image')
      setLoadNonce((value) => value + 1)
      setActionStatus({
        tone: 'success',
        message: 'Saved changes to the image file.',
      })
      try {
        await pluginContext.emit?.('note:updated', {
          id: noteId,
          type: 'image',
          title: noteRef.current?.title,
          actor: 'human',
        })
        await pluginContext.emit?.('document:updated', {
          id: noteId,
          type: 'image',
          title: noteRef.current?.title,
          actor: 'human',
        })
      } catch {
        // Event emission is best-effort.
      }
    } catch (err) {
      setActionStatus({
        tone: 'error',
        message: err instanceof Error ? err.message : String(err),
      })
    } finally {
      setBusyAction(null)
    }
  }, [
    busyAction,
    canWriteNative,
    dimensions,
    disposeStream,
    native,
    noteId,
    readOnly,
    releaseBlobSource,
    renderBlob,
    saveMime,
  ])

  const handleDownload = useCallback(async () => {
    if (busyAction !== null) return
    setBusyAction('download')
    setActionStatus(null)
    try {
      const blob = await renderBlob(exportFormat, exportQuality)
      const extension = exportExtensionForMime(
        normalizedMimeType(blob.type) || exportFormat,
      )
      const name = `${exportBaseName.trim() || baseFileName(title)}.${extension}`
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = name
      link.style.display = 'none'
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      setActionStatus({ tone: 'success', message: `Downloaded ${name}.` })
    } catch (err) {
      setActionStatus({
        tone: 'error',
        message: err instanceof Error ? err.message : String(err),
      })
    } finally {
      setBusyAction(null)
    }
  }, [busyAction, exportBaseName, exportFormat, exportQuality, renderBlob, title])

  const handleCopy = useCallback(async () => {
    if (busyAction !== null) return
    setBusyAction('copy')
    setActionStatus(null)
    try {
      const blob = await renderBlob('image/png', 100)
      if (
        typeof ClipboardItem === 'undefined' ||
        !navigator.clipboard ||
        typeof navigator.clipboard.write !== 'function'
      ) {
        throw new Error(
          'Clipboard image copy is not available in this browser.',
        )
      }
      await navigator.clipboard.write([
        new ClipboardItem({ 'image/png': blob }),
      ])
      setActionStatus({
        tone: 'success',
        message: 'Copied image to clipboard.',
      })
    } catch (err) {
      setActionStatus({
        tone: 'error',
        message: err instanceof Error ? err.message : String(err),
      })
    } finally {
      setBusyAction(null)
    }
  }, [busyAction, renderBlob])

  const handleSaveCopy = useCallback(async () => {
    if (!pluginContext || busyAction !== null || readOnly) return
    setBusyAction('copy-save')
    setActionStatus(null)
    try {
      const blob = await renderBlob(exportFormat, exportQuality)
      const bytes = await blob.arrayBuffer()
      const extension = exportExtensionForMime(
        normalizedMimeType(blob.type) || exportFormat,
      )
      const outName = `${exportBaseName.trim() || baseFileName(title)}.${extension}`
      const folderId = noteRef.current?.folders?.[0]?.folderId || null
      const can = (await pluginContext.executeCommand(
        'document.canImportNative',
        { type: 'image' },
      )) as { supported?: boolean; reason?: string; maxBytes?: number } | null
      if (!can?.supported) {
        throw new Error(
          can?.reason || 'This space cannot store image files.',
        )
      }
      if (can.maxBytes && bytes.byteLength > can.maxBytes) {
        throw new Error(`${outName} is too large for this space.`)
      }
      const created = (await pluginContext.executeCommand(
        'document.importNative',
        { type: 'image', fileName: outName, bytes, folderId },
      )) as CurrentNote | null
      if (!created?.id) {
        throw new Error('This space could not save the image copy.')
      }
      setActionStatus({
        tone: 'success',
        message: `Saved copy as ${outName}.`,
      })
      await pluginContext.executeCommand('document.open', {
        id: created.id,
      })
    } catch (err) {
      setActionStatus({
        tone: 'error',
        message: err instanceof Error ? err.message : String(err),
      })
    } finally {
      setBusyAction(null)
    }
  }, [
    busyAction,
    exportBaseName,
    exportFormat,
    exportQuality,
    readOnly,
    renderBlob,
    title,
  ])

  // Publish the editor snapshot for the right-pane Image Edit panel.
  useEffect(() => {
    if (!noteId) {
      clearImagePanelState()
      return
    }
    const hasGeometryEdits =
      editState.rotation !== 0 ||
      editState.flipH ||
      editState.flipV ||
      editState.crop !== null ||
      editState.resize !== null
    const nextState: ImagePanelState = {
      documentId: noteId,
      activeTool,
      setActiveTool,
      openTool,
      readOnly,
      ready: Boolean(previewPlan && source),
      title,
      format: displayFormat,
      mimeType,
      fileSize,
      dimensions,
      adjustPanel: {
        adjustments: editState.adjustments,
        disabled: readOnly,
        hasGeometryEdits,
        onAdjust: handleAdjust,
        onPreset: handlePreset,
        onResetAdjustments: handleResetAdjustments,
        onResetAll: handleResetAll,
        onClose: () => setActiveTool(null),
      },
      cropPanel:
        cropDraft && orientedDims
          ? {
              draft: cropDraft,
              aspect: cropAspect,
              imageWidth: orientedDims.width,
              imageHeight: orientedDims.height,
              hasExistingCrop: editState.crop !== null,
              disabled: readOnly,
              onAspect: handleCropAspect,
              onSelectFull: handleCropSelectFull,
              onRemoveCrop: handleCropRemove,
              onApply: handleCropApply,
              onCancel: cancelCrop,
            }
          : null,
      resizePanel:
        resizeBasePlan && dimensions
          ? {
              baseWidth: resizeBasePlan.logicalWidth,
              baseHeight: resizeBasePlan.logicalHeight,
              resize: editState.resize,
              disabled: readOnly,
              onApply: handleApplyResize,
              onReset: handleResetResize,
              onClose: () => setActiveTool(null),
              onResetAll: handleResetAll,
              hasGeometryEdits,
            }
          : null,
      resizeKey: `${resizeBasePlan?.logicalWidth ?? 0}x${resizeBasePlan?.logicalHeight ?? 0}:${editState.resize?.width ?? 0}x${editState.resize?.height ?? 0}`,
      exportPanel: {
        format: exportFormat,
        quality: exportQuality,
        baseName: exportBaseName,
        extension: exportFormatOption(exportFormat).extension,
        outputWidth: outputPlan?.logicalWidth ?? null,
        outputHeight: outputPlan?.logicalHeight ?? null,
        readOnly,
        busyAction,
        canSaveCopy: canStoreNative,
        onFormatChange: (format) => {
          setExportFormat(format)
          if (format === 'image/jpeg') setExportQuality(92)
          else if (format === 'image/webp') setExportQuality(90)
        },
        onQualityChange: setExportQuality,
        onBaseNameChange: setExportBaseName,
        onDownload: () => void handleDownload(),
        onCopy: () => void handleCopy(),
        onSaveCopy: () => void handleSaveCopy(),
        onClose: () => setActiveTool(null),
      },
      infoPanel: {
        fileName: title,
        format: displayFormat,
        mimeType,
        dimensions,
        outputDimensions: outputPlan
          ? {
              width: outputPlan.logicalWidth,
              height: outputPlan.logicalHeight,
            }
          : null,
        fileSize,
        sourceKind: source?.kind ?? null,
        editState,
        disabled: readOnly,
        onResetAll: handleResetAll,
        onClose: () => setActiveTool(null),
      },
    }
    publishImagePanelState(nextState)
  }, [
    noteId,
    activeTool,
    openTool,
    readOnly,
    previewPlan,
    source,
    title,
    displayFormat,
    mimeType,
    fileSize,
    dimensions,
    editState,
    cropDraft,
    cropAspect,
    orientedDims,
    resizeBasePlan,
    exportFormat,
    exportQuality,
    exportBaseName,
    outputPlan,
    busyAction,
    canStoreNative,
    handleAdjust,
    handlePreset,
    handleResetAdjustments,
    handleResetAll,
    handleCropAspect,
    handleCropSelectFull,
    handleCropRemove,
    handleCropApply,
    cancelCrop,
    handleApplyResize,
    handleResetResize,
    handleDownload,
    handleCopy,
    handleSaveCopy,
  ])

  useEffect(() => {
    return () => {
      clearImagePanelState(noteId)
    }
  }, [noteId])

  // Keyboard shortcuts follow the focused viewer and ignore typing targets.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (target) {
        const tag = target.tagName
        if (
          tag === 'INPUT' ||
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          target.isContentEditable
        ) {
          return
        }
      }
      if (!dimensions || !source) return
      const key = event.key
      const lower = key.toLowerCase()
      const mod = event.metaKey || event.ctrlKey
      if (mod && lower === 's') {
        event.preventDefault()
        if (!readOnly) void handleSave()
        return
      }
      if (mod && lower === 'z') {
        event.preventDefault()
        if (event.shiftKey) handleRedo()
        else handleUndo()
        return
      }
      if (mod && lower === 'y') {
        event.preventDefault()
        handleRedo()
        return
      }
      if (mod) return
      if (key === 'Escape') {
        if (activeTool === 'crop') {
          event.preventDefault()
          cancelCrop()
        } else if (activeTool) {
          event.preventDefault()
          setActiveTool(null)
        }
        return
      }
      if (activeTool === 'crop') {
        if (key === 'Enter') {
          event.preventDefault()
          handleCropApply()
        }
        return
      }
      if (key === '+' || key === '=') {
        event.preventDefault()
        zoomIn()
        return
      }
      if (key === '-' || key === '_') {
        event.preventDefault()
        zoomOut()
        return
      }
      if (key === '0') {
        event.preventDefault()
        fitView()
        return
      }
      if (key === '1') {
        event.preventDefault()
        actualSize()
        return
      }
      if (lower === 'f') {
        event.preventDefault()
        void toggleFullscreen()
        return
      }
      if (lower === 'i') {
        event.preventDefault()
        openTool('info')
        return
      }
      if (lower === 'c') {
        if (readOnly) return
        event.preventDefault()
        openTool('crop')
        return
      }
      if (lower === 'a') {
        event.preventDefault()
        openTool('adjust')
        return
      }
      if (lower === 'r') {
        if (readOnly) return
        event.preventDefault()
        handleRotate(event.shiftKey ? 'ccw' : 'cw')
        return
      }
      if (lower === 'h') {
        if (readOnly) return
        event.preventDefault()
        handleFlip('horizontal')
        return
      }
      if (lower === 'v') {
        if (readOnly) return
        event.preventDefault()
        handleFlip('vertical')
        return
      }
      if (key === 'ArrowLeft') {
        event.preventDefault()
        goSibling(-1)
        return
      }
      if (key === 'ArrowRight') {
        event.preventDefault()
        goSibling(1)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [
    activeTool,
    actualSize,
    cancelCrop,
    dimensions,
    fitView,
    goSibling,
    handleCropApply,
    handleFlip,
    handleRedo,
    handleRotate,
    handleSave,
    handleUndo,
    openTool,
    readOnly,
    source,
    toggleFullscreen,
    zoomIn,
    zoomOut,
  ])

  const showCropOverlay = Boolean(
    cropMode &&
      cropDraft &&
      imageBounds &&
      orientedDims &&
      !readOnly,
  )
  const showZoomPill = Boolean(previewPlan && source)
  const hasSiblings = siblings.length > 1
  const canGoPrev = hasSiblings && siblingsIndex > 0
  const canGoNext =
    hasSiblings && siblingsIndex >= 0 && siblingsIndex < siblings.length - 1

  return (
    <div ref={rootRef} className="rg-iv-editor">
      <style>{IMAGE_VIEWER_CSS}</style>
      <header className="rg-iv-header">
        <span className="rg-iv-header-icon" aria-hidden="true">
          <ImageIcon size={15} />
        </span>
        <div className="rg-iv-title-block">
          <span className="rg-iv-header-title" title={title}>
            {title}
          </span>
          {displayFormat ? (
            <span className="rg-iv-badge">{formatLabel(displayFormat)}</span>
          ) : null}
          {dirty ? (
            <span className="rg-iv-badge rg-iv-badge-edited">Edited</span>
          ) : null}
        </div>
        <div className="rg-iv-header-actions">
          {hasSiblings ? (
            <>
              <button
                type="button"
                className="rg-iv-icon-btn"
                aria-label="Previous image"
                title="Previous image"
                onClick={() => goSibling(-1)}
                disabled={!canGoPrev}
              >
                <ChevronLeft size={16} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="rg-iv-icon-btn"
                aria-label="Next image"
                title="Next image"
                onClick={() => goSibling(1)}
                disabled={!canGoNext}
              >
                <ChevronRight size={16} aria-hidden="true" />
              </button>
              <span className="rg-iv-divider-v" aria-hidden="true" />
            </>
          ) : null}
          <button
            type="button"
            className="rg-iv-icon-btn"
            aria-label="Undo edit"
            title="Undo (Ctrl+Z)"
            onClick={handleUndo}
            disabled={history.past.length === 0 || readOnly || busyAction !== null}
          >
            <Undo2 size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="rg-iv-icon-btn"
            aria-label="Redo edit"
            title="Redo (Ctrl+Shift+Z)"
            onClick={handleRedo}
            disabled={
              history.future.length === 0 || readOnly || busyAction !== null
            }
          >
            <Redo2 size={15} aria-hidden="true" />
          </button>
          {native ? (
            <button
              type="button"
              className={`rg-iv-btn${canSave ? ' rg-iv-btn-primary' : ''}`}
              onClick={() => void handleSave()}
              disabled={!canSave}
              title={saveHint}
              aria-label="Save changes"
            >
              <Save size={14} aria-hidden="true" />
              <span className="rg-iv-btn-label">
                {busyAction === 'save' ? 'Saving...' : 'Save'}
              </span>
            </button>
          ) : null}
          <button
            type="button"
            className="rg-iv-btn rg-iv-btn-secondary"
            aria-label="Export image"
            aria-pressed={activeTool === 'export' ? 'true' : 'false'}
            title="Export, copy, or save a copy"
            onClick={() => openTool('export')}
            disabled={!previewPlan}
          >
            <Download size={14} aria-hidden="true" />
            <span className="rg-iv-btn-label">Export</span>
          </button>
          <button
            type="button"
            className="rg-iv-icon-btn"
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            title={isFullscreen ? 'Exit fullscreen (F)' : 'Fullscreen (F)'}
            aria-pressed={isFullscreen ? 'true' : 'false'}
            onClick={() => void toggleFullscreen()}
          >
            {isFullscreen ? (
              <Minimize2 size={15} aria-hidden="true" />
            ) : (
              <Maximize2 size={15} aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            className="rg-iv-icon-btn"
            aria-label="Open image file"
            title="Open image file"
            onClick={() => fileInputRef.current?.click()}
            disabled={readOnly}
          >
            <Upload size={15} aria-hidden="true" />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept={IMAGE_FILE_ACCEPT}
            className="rg-iv-hidden-input"
            aria-label="Choose image file"
            onChange={onPickFile}
          />
        </div>
      </header>

      <div className="rg-iv-main">
        <aside className="rg-iv-rail" aria-label="Image tools">
          <div className="rg-iv-rail-group">
            <button
              type="button"
              className="rg-iv-icon-btn"
              aria-label="Zoom out"
              title="Zoom out (-)"
              onClick={zoomOut}
              disabled={!previewPlan}
            >
              <ZoomOut size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="rg-iv-icon-btn"
              aria-label="Zoom in"
              title="Zoom in (+)"
              onClick={zoomIn}
              disabled={!previewPlan}
            >
              <ZoomIn size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="rg-iv-icon-btn"
              aria-label="Fit to view"
              title="Fit to view (0)"
              aria-pressed={zoomMode === 'fit' ? 'true' : 'false'}
              onClick={fitView}
              disabled={!previewPlan}
            >
              <Maximize size={15} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="rg-iv-icon-btn"
              aria-label="Actual size"
              title="Actual size (1)"
              aria-pressed={
                zoomMode === 'manual' && Math.abs(effectiveZoom - 1) < 0.001
                  ? 'true'
                  : 'false'
              }
              onClick={actualSize}
              disabled={!previewPlan}
            >
              <Scan size={15} aria-hidden="true" />
            </button>
          </div>

          <div className="rg-iv-rail-sep" aria-hidden="true" />

          <div className="rg-iv-rail-group">
            <button
              type="button"
              className="rg-iv-icon-btn"
              aria-label="Rotate left"
              title="Rotate 90° left (Shift+R)"
              onClick={() => handleRotate('ccw')}
              disabled={!previewPlan || readOnly || cropMode}
            >
              <RotateCcw size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="rg-iv-icon-btn"
              aria-label="Rotate right"
              title="Rotate 90° right (R)"
              onClick={() => handleRotate('cw')}
              disabled={!previewPlan || readOnly || cropMode}
            >
              <RotateCw size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="rg-iv-icon-btn"
              aria-label="Flip horizontally"
              title="Flip horizontally (H)"
              onClick={() => handleFlip('horizontal')}
              disabled={!previewPlan || readOnly || cropMode}
            >
              <FlipHorizontal2 size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="rg-iv-icon-btn"
              aria-label="Flip vertically"
              title="Flip vertically (V)"
              onClick={() => handleFlip('vertical')}
              disabled={!previewPlan || readOnly || cropMode}
            >
              <FlipVertical2 size={16} aria-hidden="true" />
            </button>
          </div>

          <div className="rg-iv-rail-sep" aria-hidden="true" />

          <div className="rg-iv-rail-group">
            <button
              type="button"
              className="rg-iv-icon-btn"
              aria-label="Crop image"
              title="Crop (C)"
              aria-pressed={activeTool === 'crop' ? 'true' : 'false'}
              onClick={() => openTool('crop')}
              disabled={!previewPlan || readOnly}
            >
              <CropIcon size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="rg-iv-icon-btn"
              aria-label="Adjust colors"
              title="Adjust colors (A)"
              aria-pressed={activeTool === 'adjust' ? 'true' : 'false'}
              onClick={() => openTool('adjust')}
              disabled={!previewPlan || readOnly}
            >
              <SlidersHorizontal size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="rg-iv-icon-btn"
              aria-label="Resize image"
              title="Resize"
              aria-pressed={activeTool === 'resize' ? 'true' : 'false'}
              onClick={() => openTool('resize')}
              disabled={!previewPlan || readOnly}
            >
              <Scaling size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="rg-iv-icon-btn"
              aria-label="Image info"
              title="Image info (I)"
              aria-pressed={activeTool === 'info' ? 'true' : 'false'}
              onClick={() => openTool('info')}
              disabled={!previewPlan}
            >
              <Info size={16} aria-hidden="true" />
            </button>
          </div>
        </aside>

        <div className="rg-iv-stage-wrap">
          <div
            ref={stageRef}
            className="rg-iv-stage"
            data-tool={activeTool ?? 'view'}
            data-pannable={canPan ? 'true' : 'false'}
            data-panning={panning ? 'true' : 'false'}
            onPointerDown={handleStagePointerDown}
            onPointerMove={handleStagePointerMove}
            onPointerUp={endPan}
            onPointerCancel={endPan}
            onDoubleClick={() => {
              if (!cropMode) toggleFitActual()
            }}
            onDragOver={(event) => {
              event.preventDefault()
              if (!readOnly) setIsDragging(true)
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
          >
            {source ? (
              <div
                className="rg-iv-image-layer"
                style={
                  imageBounds
                    ? {
                        left: imageBounds.left,
                        top: imageBounds.top,
                        width: imageBounds.width,
                        height: imageBounds.height,
                      }
                    : {
                        left: 0,
                        top: 0,
                        width: 1,
                        height: 1,
                        opacity: 0,
                      }
                }
              >
                <img
                  ref={imgRef}
                  src={source.url}
                  alt={title}
                  draggable={false}
                  onLoad={handleImageLoad}
                  onError={handleImageError}
                  style={{ display: showCanvas ? 'none' : 'block' }}
                />
                {showCanvas ? <canvas ref={canvasRef} aria-hidden="true" /> : null}
              </div>
            ) : null}

            {showCropOverlay && imageBounds && cropDraft && orientedDims ? (
              <CropOverlay
                bounds={imageBounds}
                rect={cropDraft}
                aspect={cropAspect}
                imageWidth={orientedDims.width}
                imageHeight={orientedDims.height}
                onChange={setCropDraft}
              />
            ) : null}

            {showZoomPill ? (
              <div className="rg-iv-zoom-pill" aria-label="Zoom controls">
                <button
                  type="button"
                  className="rg-iv-zoom-btn"
                  aria-label="Decrease zoom"
                  onClick={zoomOut}
                >
                  <ZoomOut size={14} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="rg-iv-zoom-value"
                  aria-label="Toggle fit or actual size"
                  title="Toggle fit / 100%"
                  onClick={toggleFitActual}
                >
                  {Math.round(effectiveZoom * 100)}%
                </button>
                <button
                  type="button"
                  className="rg-iv-zoom-btn"
                  aria-label="Increase zoom"
                  onClick={zoomIn}
                >
                  <ZoomIn size={14} aria-hidden="true" />
                </button>
              </div>
            ) : null}

            {loading ? (
              <div className="rg-iv-loading" role="status">
                <div className="rg-iv-spinner" aria-hidden="true" />
                <span>{loadingLabel}...</span>
              </div>
            ) : null}

            {!source && !loading ? (
              <button
                type="button"
                className="rg-iv-dropzone"
                data-dragging={isDragging ? 'true' : 'false'}
                onClick={() => fileInputRef.current?.click()}
                disabled={readOnly}
              >
                <span className="rg-iv-dropzone-icon" aria-hidden="true">
                  <ImagePlus />
                </span>
                <p className="rg-iv-dropzone-title">Drop an image here</p>
                <p className="rg-iv-dropzone-subtitle">
                  PNG, JPEG, GIF, WebP, AVIF, BMP, SVG, or ICO, or click to
                  choose
                </p>
                <p className="rg-iv-dropzone-hint">
                  Images open with native streaming when the space supports it.
                </p>
              </button>
            ) : null}

            {error ? (
              <div className="rg-iv-error-banner" role="alert">
                <span>{error}</span>
                {native ? (
                  <button
                    type="button"
                    className="rg-iv-retry"
                    onClick={handleRetry}
                  >
                    Retry
                  </button>
                ) : null}
              </div>
            ) : null}

            {actionStatus ? (
              <div
                className="rg-iv-toast"
                data-tone={actionStatus.tone}
                role={actionStatus.tone === 'error' ? 'alert' : 'status'}
              >
                <span>{actionStatus.message}</span>
                <button
                  type="button"
                  className="rg-iv-toast-close"
                  aria-label="Dismiss message"
                  onClick={() => setActionStatus(null)}
                >
                  <X size={12} aria-hidden="true" />
                </button>
              </div>
            ) : null}
          </div>

          <div className="rg-iv-statusbar">
            <div className="rg-iv-status-group">
              {source ? (
                <span
                  className="rg-iv-source-pill"
                  title={
                    source.kind === 'stream'
                      ? 'Displayed directly from the native stream'
                      : 'Loaded into memory from bytes'
                  }
                >
                  {source.kind === 'stream' ? (
                    <span className="rg-iv-live-dot" aria-hidden="true" />
                  ) : null}
                  {source.kind === 'stream' ? 'Streaming' : 'Buffered'}
                </span>
              ) : null}
              {previewPlan ? (
                <span className="rg-iv-status-item">
                  {previewPlan.logicalWidth} × {previewPlan.logicalHeight} px
                </span>
              ) : null}
              {fileSize > 0 ? (
                <span className="rg-iv-status-item rg-iv-status-optional">
                  {formatBytes(fileSize)}
                </span>
              ) : null}
            </div>
            <div className="rg-iv-status-group">
              {displayFormat ? (
                <span className="rg-iv-status-item">
                  {formatLabel(displayFormat)}
                </span>
              ) : null}
              {dirty ? (
                <span className="rg-iv-status-item rg-iv-status-optional">
                  Unsaved edits
                </span>
              ) : null}
            </div>
          </div>
        </div>

      </div>
    </div>
  )
}
