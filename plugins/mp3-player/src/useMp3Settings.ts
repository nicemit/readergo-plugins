import { useCallback, useEffect, useState } from 'react'
import {
  MP3_SETTINGS_STORAGE_KEY,
  loadMp3Settings,
  saveMp3Settings,
  subscribeMp3Settings,
  type Mp3PlayerSettings,
} from './settings'

export function useMp3Settings(): [
  Mp3PlayerSettings,
  (patch: Partial<Mp3PlayerSettings>) => void,
] {
  const [settings, setSettings] = useState<Mp3PlayerSettings>(() =>
    loadMp3Settings(),
  )

  useEffect(() => {
    setSettings(loadMp3Settings())
    const unsubscribe = subscribeMp3Settings(() => {
      setSettings(loadMp3Settings())
    })
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === MP3_SETTINGS_STORAGE_KEY) {
        setSettings(loadMp3Settings())
      }
    }
    window.addEventListener('storage', onStorage)
    return () => {
      unsubscribe()
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  const updateSettings = useCallback((patch: Partial<Mp3PlayerSettings>) => {
    saveMp3Settings({ ...loadMp3Settings(), ...patch })
  }, [])

  return [settings, updateSettings]
}
