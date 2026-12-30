import { useCallback, useEffect, useRef, useState } from 'react'
import { fetchNotifications } from '../services/notifications'
import type { NotificationsData } from '../types'
import { BASE_URL, getToken } from '../../../lib/api'
import { playNotificationSound, unlockNotificationSound } from '../lib/notificationSound'

const POLL_MS = 30_000
const EMPTY: NotificationsData = { unread: 0, escalateTo: null, notifications: [] }

/** Notifications de l'utilisateur, actualisées toutes les 30 s (et quand la fenêtre reprend le focus). */
export function useNotifications() {
  const [data, setData] = useState<NotificationsData>(EMPTY)
  const previousUnread = useRef<number | null>(null)

  const refresh = useCallback(async () => {
    try {
      const next = await fetchNotifications()
      if (previousUnread.current !== null && next.unread > previousUnread.current) {
        void playNotificationSound()
      }
      previousUnread.current = next.unread
      setData(next)
    } catch {
      // Réseau coupé ou session expirée : on garde la dernière liste, la prochaine actualisation réessaiera.
    }
  }, [])

  useEffect(() => {
    let controller: AbortController | undefined
    let reconnectTimer: number | undefined
    let stopped = false

    const connect = async () => {
      if (stopped) return
      controller = new AbortController()
      try {
        const token = getToken()
        const response = await fetch(`${BASE_URL}/notifications/stream`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          signal: controller.signal,
        })
        if (!response.ok || !response.body) throw new Error('Flux de notifications indisponible')
        const reader = response.body.getReader()
        const decoder = new TextDecoder()
        let buffer = ''
        while (!stopped) {
          const { done, value } = await reader.read()
          if (done) break
          buffer += decoder.decode(value, { stream: true })
          if (buffer.includes('\n\n')) {
            const frames = buffer.split('\n\n')
            buffer = frames.pop() ?? ''
            if (frames.some((frame) => frame.includes('event: notifications'))) {
              // refresh() joue le son si le nombre de non-lues augmente.
              void refresh()
            }
          }
        }
      } catch {
        // Le polling ci-dessous reste actif si le flux SSE est coupé.
      }
      if (!stopped) reconnectTimer = window.setTimeout(connect, 3_000)
    }

    const unlock = () => void unlockNotificationSound()
    window.addEventListener('pointerdown', unlock, { once: true })
    window.addEventListener('keydown', unlock, { once: true })

    const initial = window.setTimeout(() => void refresh(), 0)
    void connect()
    const tick = () => document.visibilityState === 'visible' && void refresh()
    const timer = window.setInterval(tick, POLL_MS)
    window.addEventListener('focus', tick)
    return () => {
      stopped = true
      window.clearTimeout(initial)
      controller?.abort()
      if (reconnectTimer) window.clearTimeout(reconnectTimer)
      window.clearInterval(timer)
      window.removeEventListener('focus', tick)
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
    }
  }, [refresh])

  return { ...data, refresh }
}
