import { useState } from 'react'
import { Icon } from '../../../components/ui'
import type { IconName } from '../../../components/ui'
import type { DashboardEvent, DashboardEventType } from '../types'
import { formatDate, formatTime } from '../utils/format'
import styles from '../pages/Dashboard.module.css'

interface ActivityFeedProps {
  events: DashboardEvent[]
  generatedAt: string
  refreshSeconds: number
  selectedPostName: string | null
  onClearPost: () => void
}

const ICONS: Record<DashboardEventType, IconName> = {
  PRISE_POSTE: 'shield',
  RONDE: 'route',
  INCIDENT: 'flag',
  VISITEUR: 'users',
  VEHICULE: 'car',
  FIN_POSTE: 'logout',
  AUTRE: 'list',
}

export function ActivityFeed({ events, generatedAt, refreshSeconds, selectedPostName, onClearPost }: ActivityFeedProps) {
  const [showAll, setShowAll] = useState(false)
  const visibleEvents = showAll ? events : events.slice(0, 4)

  return (
    <div className={styles.panelBody}>
      <div className={styles.feedToolbar}>
        <span className={styles.liveDot} aria-hidden />
        <span>
          Actualisation automatique toutes les {refreshSeconds} s · dernière lecture {formatTime(generatedAt)}
        </span>
        {selectedPostName && (
          <button type="button" className={styles.clearFilter} onClick={onClearPost}>
            Poste : {selectedPostName} ×
          </button>
        )}
      </div>
      {events.length === 0 ? (
        <p className={styles.empty}>
          {selectedPostName
            ? `Aucun événement récent pour le poste « ${selectedPostName} » parmi les 50 derniers événements du site.`
            : 'Aucun événement enregistré sur ce site. Les lignes saisies ou importées dans les feuilles apparaîtront ici.'}
        </p>
      ) : (
        <ol className={styles.feed}>
          {visibleEvents.map((event) => (
            <li key={event.id} className={`${styles.feedItem} ${styles[`event_${event.type}`] ?? ''}`}>
              <span className={styles.feedIcon}>
                <Icon name={ICONS[event.type] ?? 'list'} size={16} />
              </span>
              <div className={styles.feedContent}>
                <div className={styles.feedHead}>
                  <strong>{event.typeLabel}</strong>
                  <span className={styles.feedPost}>{event.postName}</span>
                  <time dateTime={event.occurredAt} title={formatDate(event.occurredAt)}>
                    {formatTime(event.occurredAt)}
                  </time>
                </div>
                <p className={styles.feedText}>{event.description.replace(/\s+/g, ' ')}</p>
                <div className={styles.feedMeta}>
                  <span>{event.sheetName}</span>
                  {event.agent && <span>{event.agent}</span>}
                  {event.source && <span>Import : {event.source}</span>}
                  {event.rowNumber && <span>Ligne {event.rowNumber}</span>}
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}
      {events.length > 4 && (
        <button type="button" className={styles.moreLink} onClick={() => setShowAll((value) => !value)}>
          {showAll ? 'Réduire' : `Voir tous les événements (${events.length})`}
        </button>
      )}
    </div>
  )
}
