import { useCallback, useEffect, useRef, useState } from 'react'
import { fetchNotifications } from '../services/notifications'
import type { NotificationsData } from '../types'
import { BASE_URL, getToken } from '../../../lib/api'
import { playNotificationSound } from '../lib/notificationSound'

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
              void refresh()
              playNotificationSound()
            }
          }
        }
      } catch {
        // Le polling ci-dessous reste actif si le flux SSE est coupé.
      }
      if (!stopped) reconnectTimer = window.setTimeout(connect, 3_000)
    }

    void refresh()
    void connect()
    const tick = () => document.visibilityState === 'visible' && void refresh()
    const timer = window.setInterval(tick, POLL_MS)
    window.addEventListener('focus', tick)
    return () => {
      stopped = true
      controller?.abort()
      if (reconnectTimer) window.clearTimeout(reconnectTimer)
      window.clearInterval(timer)
      window.removeEventListener('focus', tick)
    }
  }, [refresh])

  return { ...data, refresh }
}
