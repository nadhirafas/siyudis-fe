import { useEffect, useState } from 'react'
import { getToken, getUser, saveUser } from '../services/auth'
import { getProfile } from '../services/mahasiswaApi'

function extractProfileObject(raw) {
  if (!raw || typeof raw !== 'object') return null
  if (raw.user && typeof raw.user === 'object') return raw.user
  if (raw.data && typeof raw.data === 'object') {
    if (raw.data.user && typeof raw.data.user === 'object') return raw.data.user
    return raw.data
  }
  return raw
}

export default function useCurrentUser() {
  const [user, setUser] = useState(() => getUser())

  useEffect(() => {
    let cancelled = false

    const syncFromStorage = () => {
      if (!cancelled) {
        setUser(getUser())
      }
    }

    window.addEventListener('siyudis-user-updated', syncFromStorage)
    window.addEventListener('storage', syncFromStorage)

    if (!getToken()) {
      return () => {
        cancelled = true
        window.removeEventListener('siyudis-user-updated', syncFromStorage)
        window.removeEventListener('storage', syncFromStorage)
      }
    }

    getProfile()
      .then((raw) => {
        const profile = extractProfileObject(raw)
        if (cancelled || !profile) return
        const currentSession = getUser() || {}
        const merged = { ...currentSession, ...profile }
        saveUser(merged)
        setUser(merged)
      })
      .catch(() => {})

    return () => {
      cancelled = true
      window.removeEventListener('siyudis-user-updated', syncFromStorage)
      window.removeEventListener('storage', syncFromStorage)
    }
  }, [])

  return user
}