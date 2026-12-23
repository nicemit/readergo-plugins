import { useCallback, useEffect, useState } from 'react'
import {
  VIDEO_SETTINGS_STORAGE_KEY,
  loadVideoSettings,
  saveVideoSettings,
  subscribeVideoSettings,
  type VideoPlayerSettings,
} from './settings'

export function useVideoSettings(): [
  VideoPlayerSettings,
  (patch: Partial<VideoPlayerSettings>) => void,
] {
  const [settings, setSettings] = useState<VideoPlayerSettings>(() =>
    loadVideoSettings(),
  )

  useEffect(() => {
    setSettings(loadVideoSettings())
    const unsubscribe = subscribeVideoSettings(() => {
      setSettings(loadVideoSettings())
    })
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === VIDEO_SETTINGS_STORAGE_KEY) {
        setSettings(loadVideoSettings())
      }
    }
    window.addEventListener('storage', onStorage)
    return () => {
      unsubscribe()
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  const updateSettings = useCallback((patch: Partial<VideoPlayerSettings>) => {
    saveVideoSettings({ ...loadVideoSettings(), ...patch })
  }, [])

  return [settings, updateSettings]
}
