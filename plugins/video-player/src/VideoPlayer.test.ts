/** @vitest-environment jsdom */

import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { VideoPlayer, type VideoPlayerProps } from './VideoPlayer'

let container: HTMLDivElement
let root: Root
let originalPlay: typeof HTMLMediaElement.prototype.play
let originalPause: typeof HTMLMediaElement.prototype.pause
let originalPipEnabled: PropertyDescriptor | undefined
let originalPipRequest: PropertyDescriptor | undefined
let originalRequestFullscreen: PropertyDescriptor | undefined
let originalExitFullscreen: PropertyDescriptor | undefined
let originalFullscreenElement: PropertyDescriptor | undefined
let originalToBlob: PropertyDescriptor | undefined

function setNativeValue(
  element: HTMLInputElement | HTMLSelectElement,
  value: string,
) {
  const prototype =
    element instanceof HTMLSelectElement
      ? HTMLSelectElement.prototype
      : HTMLInputElement.prototype
  const setter = Object.getOwnPropertyDescriptor(prototype, 'value')?.set
  setter?.call(element, value)
}

async function flush(rounds = 2) {
  for (let i = 0; i < rounds; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
  }
}

function defaultProps(
  overrides: Partial<VideoPlayerProps> = {},
): VideoPlayerProps {
  return {
    videoUrl: '/api/notes/v1/bytes?stream=1',
    title: 'Demo clip.mp4',
    format: 'mp4',
    autoplay: true,
    loop: false,
    ambientGlow: false,
    defaultPlaybackRate: 1,
    ...overrides,
  }
}

async function renderPlayer(overrides: Partial<VideoPlayerProps> = {}) {
  const props = defaultProps(overrides)
  await act(async () => {
    root.render(createElement(VideoPlayer, props))
  })
  await flush()
  return props
}

function getVideo(): HTMLVideoElement {
  const video = container.querySelector('video') as HTMLVideoElement | null
  if (!video) throw new Error('Video element was not rendered')
  return video
}

function installMediaProps(
  video: HTMLVideoElement,
  options: {
    duration?: number
    currentTime?: number
    volume?: number
    muted?: boolean
    paused?: boolean
  } = {},
) {
  const state = {
    duration: options.duration ?? 100,
    currentTime: options.currentTime ?? 0,
    volume: options.volume ?? 1,
    muted: options.muted ?? false,
    paused: options.paused ?? true,
  }
  Object.defineProperty(video, 'duration', {
    configurable: true,
    get: () => state.duration,
    set: (value: number) => {
      state.duration = value
    },
  })
  Object.defineProperty(video, 'currentTime', {
    configurable: true,
    get: () => state.currentTime,
    set: (value: number) => {
      state.currentTime = value
    },
  })
  Object.defineProperty(video, 'volume', {
    configurable: true,
    get: () => state.volume,
    set: (value: number) => {
      state.volume = value
    },
  })
  Object.defineProperty(video, 'muted', {
    configurable: true,
    get: () => state.muted,
    set: (value: boolean) => {
      state.muted = value
    },
  })
  Object.defineProperty(video, 'paused', {
    configurable: true,
    get: () => state.paused,
    set: (value: boolean) => {
      state.paused = value
    },
  })
  return state
}

function buttonByLabel(label: string): HTMLButtonElement | null {
  return container.querySelector(
    `button[aria-label="${label}"]`,
  ) as HTMLButtonElement | null
}

beforeEach(() => {
  ;(
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)

  originalPlay = window.HTMLMediaElement.prototype.play
  originalPause = window.HTMLMediaElement.prototype.pause
  Object.defineProperty(window.HTMLMediaElement.prototype, 'play', {
    configurable: true,
    writable: true,
    value: vi.fn().mockResolvedValue(undefined),
  })
  Object.defineProperty(window.HTMLMediaElement.prototype, 'pause', {
    configurable: true,
    writable: true,
    value: vi.fn(),
  })
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  originalPipEnabled = Object.getOwnPropertyDescriptor(
    document,
    'pictureInPictureEnabled',
  )
  originalPipRequest = Object.getOwnPropertyDescriptor(
    HTMLVideoElement.prototype,
    'requestPictureInPicture',
  )
  originalRequestFullscreen = Object.getOwnPropertyDescriptor(
    HTMLElement.prototype,
    'requestFullscreen',
  )
  originalExitFullscreen = Object.getOwnPropertyDescriptor(
    document,
    'exitFullscreen',
  )
  originalFullscreenElement = Object.getOwnPropertyDescriptor(
    document,
    'fullscreenElement',
  )
  originalToBlob = Object.getOwnPropertyDescriptor(
    HTMLCanvasElement.prototype,
    'toBlob',
  )
})

afterEach(async () => {
  await act(async () => {
    root.unmount()
  })
  container.remove()
  document.body.innerHTML = ''
  Object.defineProperty(window.HTMLMediaElement.prototype, 'play', {
    configurable: true,
    writable: true,
    value: originalPlay,
  })
  Object.defineProperty(window.HTMLMediaElement.prototype, 'pause', {
    configurable: true,
    writable: true,
    value: originalPause,
  })
  if (originalPipEnabled) {
    Object.defineProperty(document, 'pictureInPictureEnabled', originalPipEnabled)
  } else {
    delete (document as unknown as { pictureInPictureEnabled?: boolean })
      .pictureInPictureEnabled
  }
  if (originalPipRequest) {
    Object.defineProperty(
      HTMLVideoElement.prototype,
      'requestPictureInPicture',
      originalPipRequest,
    )
  } else {
    delete (
      HTMLVideoElement.prototype as unknown as {
        requestPictureInPicture?: unknown
      }
    ).requestPictureInPicture
  }
  if (originalRequestFullscreen) {
    Object.defineProperty(
      HTMLElement.prototype,
      'requestFullscreen',
      originalRequestFullscreen,
    )
  } else {
    delete (HTMLElement.prototype as unknown as { requestFullscreen?: unknown })
      .requestFullscreen
  }
  if (originalExitFullscreen) {
    Object.defineProperty(document, 'exitFullscreen', originalExitFullscreen)
  } else {
    delete (document as unknown as { exitFullscreen?: unknown })
      .exitFullscreen
  }
  if (originalFullscreenElement) {
    Object.defineProperty(
      document,
      'fullscreenElement',
      originalFullscreenElement,
    )
  } else {
    delete (document as unknown as { fullscreenElement?: unknown })
      .fullscreenElement
  }
  if (originalToBlob) {
    Object.defineProperty(
      HTMLCanvasElement.prototype,
      'toBlob',
      originalToBlob,
    )
  } else {
    delete (HTMLCanvasElement.prototype as unknown as { toBlob?: unknown })
      .toBlob
  }
  vi.restoreAllMocks()
})

describe('VideoPlayer', () => {
  it('renders custom controls, autoplays, and exposes metadata facts', async () => {
    const onSourceReady = vi.fn()
    await renderPlayer({ onSourceReady })

    expect(window.HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(1)
    const video = getVideo()
    expect(video.getAttribute('src')).toBe('/api/notes/v1/bytes?stream=1')
    expect(video.hasAttribute('controls')).toBe(false)
    expect(video.hasAttribute('playsinline')).toBe(true)
    const player = container.querySelector('.rg-vp-player') as HTMLDivElement
    expect(player.getAttribute('role')).toBe('region')
    expect(player.getAttribute('aria-label')).toBe('Video player')
    expect(player.getAttribute('data-playing')).toBe('false')
    expect(player.getAttribute('data-controls')).toBe('visible')

    expect(buttonByLabel('Play')).toBeTruthy()
    expect(buttonByLabel('Play video')).toBeTruthy()
    expect(buttonByLabel('Skip back 10 seconds')).toBeTruthy()
    expect(buttonByLabel('Skip forward 10 seconds')).toBeTruthy()
    expect(buttonByLabel('Mute')).toBeTruthy()
    expect(buttonByLabel('Loop video')).toBeTruthy()
    expect(buttonByLabel('Save frame as PNG')).toBeTruthy()
    expect(buttonByLabel('Playback speed')).toBeTruthy()
    expect(buttonByLabel('Keyboard shortcuts')).toBeTruthy()
    expect(buttonByLabel('Fullscreen')).toBeTruthy()
    expect(buttonByLabel('Picture-in-Picture')).toBeNull()
    expect(buttonByLabel('Toggle captions')).toBeNull()
    expect(container.textContent).toContain('Demo clip.mp4')
    expect(container.textContent).toContain('MP4')

    Object.defineProperty(video, 'videoWidth', {
      configurable: true,
      value: 1920,
    })
    Object.defineProperty(video, 'videoHeight', {
      configurable: true,
      value: 1080,
    })
    installMediaProps(video, { duration: 125 })
    await act(async () => {
      video.dispatchEvent(new Event('loadedmetadata'))
    })
    expect(onSourceReady).toHaveBeenCalledTimes(1)
    expect(container.textContent).toContain('0:00')
    expect(container.textContent).toContain('2:05')
    expect(container.textContent).toContain('1080p')
    const seek = container.querySelector(
      'input[aria-label="Seek"]',
    ) as HTMLInputElement
    expect(seek.disabled).toBe(false)
    expect(seek.max).toBe('125')
  })

  it('handles play, pause, skipping, seeking, speed, volume, mute, and loop', async () => {
    const onLoopChange = vi.fn()
    await renderPlayer({ autoplay: false, onLoopChange })
    const video = getVideo()
    const state = installMediaProps(video, { duration: 120 })
    await act(async () => {
      video.dispatchEvent(new Event('loadedmetadata'))
    })

    const playMock = window.HTMLMediaElement.prototype.play as ReturnType<
      typeof vi.fn
    >
    const pauseMock = window.HTMLMediaElement.prototype.pause as ReturnType<
      typeof vi.fn
    >
    expect(playMock).not.toHaveBeenCalled()

    await act(async () => {
      ;(buttonByLabel('Play video') as HTMLButtonElement).click()
    })
    expect(playMock).toHaveBeenCalledTimes(1)
    await act(async () => {
      video.dispatchEvent(new Event('play'))
    })
    expect(
      container.querySelector('.rg-vp-player')?.getAttribute('data-playing'),
    ).toBe('true')
    expect(buttonByLabel('Pause')).toBeTruthy()
    expect(buttonByLabel('Play video')).toBeNull()

    state.paused = false
    await act(async () => {
      ;(buttonByLabel('Pause') as HTMLButtonElement).click()
    })
    expect(pauseMock).toHaveBeenCalledTimes(1)
    await act(async () => {
      video.dispatchEvent(new Event('pause'))
    })
    expect(
      container.querySelector('.rg-vp-player')?.getAttribute('data-playing'),
    ).toBe('false')
    state.paused = true

    await act(async () => {
      ;(buttonByLabel('Skip forward 10 seconds') as HTMLButtonElement).click()
    })
    expect(video.currentTime).toBe(10)
    await act(async () => {
      ;(buttonByLabel('Skip back 10 seconds') as HTMLButtonElement).click()
    })
    expect(video.currentTime).toBe(0)

    const seek = container.querySelector(
      'input[aria-label="Seek"]',
    ) as HTMLInputElement
    await act(async () => {
      setNativeValue(seek, '45')
      seek.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(video.currentTime).toBe(45)
    expect(container.textContent).toContain('0:45')

    await act(async () => {
      ;(buttonByLabel('Playback speed') as HTMLButtonElement).click()
    })
    const menu = container.querySelector(
      '[role="menu"][aria-label="Playback speed"]',
    ) as HTMLDivElement
    expect(menu).toBeTruthy()
    expect(menu.querySelectorAll('[role="menuitemradio"]')).toHaveLength(8)
    const fast = Array.from(
      menu.querySelectorAll('[role="menuitemradio"]'),
    ).find((item) => item.textContent?.includes('1.5×')) as HTMLButtonElement
    await act(async () => {
      fast.click()
    })
    expect(video.playbackRate).toBe(1.5)
    expect(buttonByLabel('Playback speed')?.textContent).toContain('1.5×')
    expect(container.querySelector('[role="menu"]')).toBeNull()

    const loop = buttonByLabel('Loop video') as HTMLButtonElement
    expect(loop.getAttribute('aria-pressed')).toBe('false')
    await act(async () => {
      loop.click()
    })
    expect(loop.getAttribute('aria-pressed')).toBe('true')
    expect(video.loop).toBe(true)
    expect(onLoopChange).toHaveBeenCalledWith(true)

    const mute = buttonByLabel('Mute') as HTMLButtonElement
    await act(async () => {
      mute.click()
    })
    expect(video.muted).toBe(true)
    expect(buttonByLabel('Unmute')).toBeTruthy()
    await act(async () => {
      ;(buttonByLabel('Unmute') as HTMLButtonElement).click()
    })
    expect(video.muted).toBe(false)

    const volume = container.querySelector(
      'input[aria-label="Volume"]',
    ) as HTMLInputElement
    await act(async () => {
      setNativeValue(volume, '0.35')
      volume.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(video.volume).toBeCloseTo(0.35, 2)
    await act(async () => {
      setNativeValue(volume, '0')
      volume.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(video.muted).toBe(true)
    await act(async () => {
      ;(buttonByLabel('Unmute') as HTMLButtonElement).click()
    })
    expect(video.muted).toBe(false)
    expect(video.volume).toBeCloseTo(0.8, 2)
  })

  it('reveals the volume slider on touch instead of muting immediately', async () => {
    await renderPlayer({ autoplay: false })
    const video = getVideo()
    installMediaProps(video)
    const button = buttonByLabel('Mute') as HTMLButtonElement
    const volume = button.closest('.rg-vp-volume') as HTMLDivElement
    expect(volume.getAttribute('data-open')).toBe('false')

    const pointerDown = new MouseEvent('pointerdown', { bubbles: true })
    Object.defineProperty(pointerDown, 'pointerType', { value: 'touch' })
    await act(async () => {
      button.dispatchEvent(pointerDown)
      button.click()
    })
    expect(volume.getAttribute('data-open')).toBe('true')
    expect(video.muted).toBe(false)

    await act(async () => {
      button.click()
    })
    expect(video.muted).toBe(true)
  })

  it('supports keyboard shortcuts, speed steps, seek preview, and shortcuts sheet', async () => {
    await renderPlayer({ autoplay: false })
    const video = getVideo()
    installMediaProps(video, { duration: 100, currentTime: 20, volume: 0.5 })
    await act(async () => {
      video.dispatchEvent(new Event('loadedmetadata'))
    })
    const player = container.querySelector('.rg-vp-player') as HTMLDivElement
    expect(player.tabIndex).toBe(0)

    const playMock = window.HTMLMediaElement.prototype.play as ReturnType<
      typeof vi.fn
    >
    await act(async () => {
      player.dispatchEvent(
        new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true }),
      )
    })
    expect(playMock).toHaveBeenCalledTimes(1)

    await act(async () => {
      player.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }),
      )
    })
    expect(video.currentTime).toBe(25)
    await act(async () => {
      player.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'j', bubbles: true }),
      )
    })
    expect(video.currentTime).toBe(15)
    await act(async () => {
      player.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'l', bubbles: true }),
      )
    })
    expect(video.currentTime).toBe(25)

    const volumeInput = container.querySelector(
      'input[aria-label="Volume"]',
    ) as HTMLInputElement
    await act(async () => {
      setNativeValue(volumeInput, '0.5')
      volumeInput.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(video.volume).toBeCloseTo(0.5, 2)
    await act(async () => {
      player.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }),
      )
    })
    expect(video.volume).toBeCloseTo(0.55, 2)
    await act(async () => {
      player.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }),
      )
    })
    expect(video.volume).toBeCloseTo(0.5, 2)
    await act(async () => {
      player.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'm', bubbles: true }),
      )
    })
    expect(video.muted).toBe(true)
    await act(async () => {
      player.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'm', bubbles: true }),
      )
    })
    expect(video.muted).toBe(false)

    await act(async () => {
      player.dispatchEvent(
        new KeyboardEvent('keydown', { key: '5', bubbles: true }),
      )
    })
    expect(video.currentTime).toBe(50)
    await act(async () => {
      player.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Home', bubbles: true }),
      )
    })
    expect(video.currentTime).toBe(0)
    await act(async () => {
      player.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'End', bubbles: true }),
      )
    })
    expect(video.currentTime).toBe(100)

    await act(async () => {
      player.dispatchEvent(
        new KeyboardEvent('keydown', { key: ',', bubbles: true }),
      )
    })
    expect(video.playbackRate).toBe(0.75)
    expect(container.textContent).toContain('Speed 0.75×')
    await act(async () => {
      player.dispatchEvent(
        new KeyboardEvent('keydown', { key: '.', bubbles: true }),
      )
    })
    expect(video.playbackRate).toBe(1)

    await act(async () => {
      player.dispatchEvent(
        new KeyboardEvent('keydown', { key: '?', bubbles: true }),
      )
    })
    expect(
      container.querySelector('[role="dialog"][aria-label="Keyboard shortcuts"]'),
    ).toBeTruthy()
    expect(container.textContent).toContain('Play or pause')
    await act(async () => {
      player.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
      )
    })
    expect(container.querySelector('[role="dialog"]')).toBeNull()

    const progressWrap = container.querySelector(
      '.rg-vp-progress-wrap',
    ) as HTMLDivElement
    vi.spyOn(progressWrap, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 200,
      height: 20,
      right: 200,
      bottom: 20,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    })
    const pointerMove = new MouseEvent('pointermove', { bubbles: true })
    Object.defineProperty(pointerMove, 'clientX', { value: 100 })
    await act(async () => {
      progressWrap.dispatchEvent(pointerMove)
    })
    expect(container.querySelector('.rg-vp-seek-tip')?.textContent).toBe('0:50')
    await act(async () => {
      progressWrap.dispatchEvent(
        new MouseEvent('pointerout', {
          bubbles: true,
          relatedTarget: document.body,
        }),
      )
    })
    expect(container.querySelector('.rg-vp-seek-tip')).toBeNull()
  })

  it('supports captions, Picture-in-Picture, fullscreen, and frame capture', async () => {
    const onSourceReady = vi.fn()
    Object.defineProperty(document, 'pictureInPictureEnabled', {
      configurable: true,
      value: true,
    })
    const requestPip = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(
      HTMLVideoElement.prototype,
      'requestPictureInPicture',
      { configurable: true, writable: true, value: requestPip },
    )
    let fullscreenElement: Element | null = null
    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      get: () => fullscreenElement,
    })
    const requestFullscreen = vi.fn(function (this: Element) {
      fullscreenElement = this
      document.dispatchEvent(new Event('fullscreenchange'))
      return Promise.resolve()
    })
    const exitFullscreen = vi.fn(() => {
      fullscreenElement = null
      document.dispatchEvent(new Event('fullscreenchange'))
      return Promise.resolve()
    })
    Object.defineProperty(HTMLElement.prototype, 'requestFullscreen', {
      configurable: true,
      writable: true,
      value: requestFullscreen,
    })
    Object.defineProperty(document, 'exitFullscreen', {
      configurable: true,
      writable: true,
      value: exitFullscreen,
    })

    await renderPlayer({ autoplay: false, onSourceReady })
    const video = getVideo()
    installMediaProps(video, { duration: 60, currentTime: 12 })
    Object.defineProperty(video, 'videoWidth', {
      configurable: true,
      value: 640,
    })
    Object.defineProperty(video, 'videoHeight', {
      configurable: true,
      value: 360,
    })
    const track = { mode: 'hidden' }
    Object.defineProperty(video, 'textTracks', {
      configurable: true,
      value: { length: 1, 0: track },
    })
    await act(async () => {
      video.dispatchEvent(new Event('loadedmetadata'))
      video.dispatchEvent(new Event('timeupdate'))
    })
    expect(container.textContent).toContain('0:12')

    const captions = buttonByLabel('Toggle captions') as HTMLButtonElement
    expect(captions).toBeTruthy()
    expect(captions.getAttribute('aria-pressed')).toBe('false')
    await act(async () => {
      captions.click()
    })
    expect(track.mode).toBe('showing')
    expect(captions.getAttribute('aria-pressed')).toBe('true')
    await act(async () => {
      captions.click()
    })
    expect(track.mode).toBe('hidden')

    const pip = buttonByLabel('Picture-in-Picture') as HTMLButtonElement
    expect(pip).toBeTruthy()
    await act(async () => {
      pip.click()
    })
    expect(requestPip).toHaveBeenCalledTimes(1)
    await act(async () => {
      video.dispatchEvent(new Event('enterpictureinpicture'))
    })
    expect(buttonByLabel('Exit Picture-in-Picture')).toBeTruthy()
    await act(async () => {
      video.dispatchEvent(new Event('leavepictureinpicture'))
    })
    expect(buttonByLabel('Picture-in-Picture')).toBeTruthy()

    const player = container.querySelector('.rg-vp-player') as HTMLDivElement
    const fullscreen = buttonByLabel('Fullscreen') as HTMLButtonElement
    await act(async () => {
      fullscreen.click()
    })
    await flush(1)
    expect(requestFullscreen).toHaveBeenCalledTimes(1)
    expect(player.getAttribute('data-fullscreen')).toBe('true')
    const exit = buttonByLabel('Exit fullscreen') as HTMLButtonElement
    expect(exit).toBeTruthy()
    await act(async () => {
      exit.click()
    })
    await flush(1)
    expect(exitFullscreen).toHaveBeenCalledTimes(1)
    expect(player.getAttribute('data-fullscreen')).toBe('false')

    const drawImage = vi.fn()
    const getContextSpy = vi
      .spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockReturnValue({ drawImage } as unknown as CanvasRenderingContext2D)
    Object.defineProperty(HTMLCanvasElement.prototype, 'toBlob', {
      configurable: true,
      writable: true,
      value: vi.fn((callback: BlobCallback) => {
        callback(new Blob(['png'], { type: 'image/png' }))
      }),
    })
    const createObjectURL = vi.fn(() => 'blob:frame-1')
    const revokeObjectURL = vi.fn()
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      writable: true,
      value: createObjectURL,
    })
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      writable: true,
      value: revokeObjectURL,
    })
    const anchorClick = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {})
    await act(async () => {
      ;(buttonByLabel('Save frame as PNG') as HTMLButtonElement).click()
    })
    expect(getContextSpy).toHaveBeenCalled()
    expect(drawImage).toHaveBeenCalledTimes(1)
    expect(anchorClick).toHaveBeenCalledTimes(1)
    const anchor = anchorClick.mock.instances[0] as unknown as HTMLAnchorElement
    expect(anchor.download).toBe('Demo-clip-0m12s.png')
    expect(container.textContent).toContain('Frame saved as PNG')
  })

  it('handles source lifecycle events, buffered ranges, errors, and autoplay blocking', async () => {
    const onSourceLoadError = vi.fn()
    const onPlaybackError = vi.fn()
    const onSourceReady = vi.fn()
    await renderPlayer({
      autoplay: false,
      onSourceReady,
      onSourceLoadError,
      onPlaybackError,
    })
    const video = getVideo()
    installMediaProps(video, { duration: 100 })
    Object.defineProperty(video, 'buffered', {
      configurable: true,
      value: {
        length: 1,
        start: () => 0,
        end: () => 40,
      },
    })
    await act(async () => {
      video.dispatchEvent(new Event('loadedmetadata'))
      video.dispatchEvent(new Event('progress'))
      video.dispatchEvent(new Event('error'))
    })
    expect(onSourceReady).toHaveBeenCalledTimes(1)
    expect(onSourceLoadError).toHaveBeenCalledTimes(1)
    expect(onPlaybackError).not.toHaveBeenCalled()

    const seek = container.querySelector(
      'input[aria-label="Seek"]',
    ) as HTMLInputElement
    expect(seek.style.getPropertyValue('--rg-vp-buffered')).toBe('40%')

    await act(async () => {
      video.dispatchEvent(new Event('playing'))
    })
    expect(onSourceLoadError).toHaveBeenCalledTimes(1)
    await act(async () => {
      video.dispatchEvent(new Event('error'))
    })
    expect(onPlaybackError).toHaveBeenCalledWith('Could not play this video.')

    await act(async () => {
      video.dispatchEvent(new Event('ended'))
    })
    expect(
      container.querySelector('.rg-vp-player')?.getAttribute('data-playing'),
    ).toBe('false')

    const blocked = Object.assign(new Error('blocked'), {
      name: 'NotAllowedError',
    })
    Object.defineProperty(window.HTMLMediaElement.prototype, 'play', {
      configurable: true,
      writable: true,
      value: vi.fn().mockRejectedValue(blocked),
    })
    await act(async () => {
      root.unmount()
    })
    root = createRoot(container)
    await renderPlayer({ autoplay: true })
    await flush()
    expect(container.textContent).toContain(
      'The browser blocked autoplay. Press Play to start.',
    )

    const retryPlay = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(window.HTMLMediaElement.prototype, 'play', {
      configurable: true,
      writable: true,
      value: retryPlay,
    })
    await act(async () => {
      ;(buttonByLabel('Play video') as HTMLButtonElement).click()
    })
    expect(container.querySelector('.rg-vp-notice')).toBeNull()
    expect(retryPlay).toHaveBeenCalledTimes(1)
  })

  it('auto-hides controls while playing and reveals them on movement', async () => {
    await renderPlayer({ autoplay: false, ambientGlow: false })
    const video = getVideo()
    installMediaProps(video)
    const player = container.querySelector('.rg-vp-player') as HTMLDivElement
    vi.useFakeTimers()
    try {
      await act(async () => {
        video.dispatchEvent(new Event('play'))
      })
      expect(player.getAttribute('data-controls')).toBe('visible')
      await act(async () => {
        player.dispatchEvent(new MouseEvent('pointermove', { bubbles: true }))
      })
      await act(async () => {
        vi.advanceTimersByTime(2700)
      })
      expect(player.getAttribute('data-controls')).toBe('hidden')

      await act(async () => {
        player.dispatchEvent(new MouseEvent('pointermove', { bubbles: true }))
      })
      expect(player.getAttribute('data-controls')).toBe('visible')

      await act(async () => {
        player.dispatchEvent(
          new KeyboardEvent('keydown', { key: '?', bubbles: true }),
        )
      })
      await act(async () => {
        vi.advanceTimersByTime(5000)
      })
      expect(player.getAttribute('data-controls')).toBe('visible')
    } finally {
      vi.useRealTimers()
    }
  })

  it('reports unsupported video codecs when canplay has no video dimensions', async () => {
    const onSourceReady = vi.fn()
    const onPlaybackError = vi.fn()
    await renderPlayer({
      autoplay: false,
      onSourceReady,
      onPlaybackError,
    })
    const video = getVideo()
    installMediaProps(video)
    await act(async () => {
      video.dispatchEvent(new Event('canplay'))
    })
    expect(onSourceReady).toHaveBeenCalledTimes(1)
    expect(onPlaybackError).toHaveBeenCalledWith(
      "This browser cannot play this video's codec or format.",
    )
  })

  it('shows an error when fullscreen is rejected', async () => {
    Object.defineProperty(HTMLElement.prototype, 'requestFullscreen', {
      configurable: true,
      writable: true,
      value: vi.fn().mockRejectedValue(new Error('denied')),
    })
    await renderPlayer({ autoplay: false })
    await act(async () => {
      ;(buttonByLabel('Fullscreen') as HTMLButtonElement).click()
    })
    await flush(1)
    expect(container.textContent).toContain(
      'Fullscreen is not available right now.',
    )
  })
})
