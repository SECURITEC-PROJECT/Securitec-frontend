import { Badge, Button } from '../../../components/ui'
import { formatDateTime } from '../../dashboard/utils/format'
import { SEVERITY_TONE, STATUS_TONE } from '../constants'
import type { DashboardAlert } from '../types'
import styles from '../pages/Alerts.module.css'

interface AlertListProps {
  alerts: DashboardAlert[]
  onOpen: (id: string) => void
  emptyText?: string
  compact?: boolean
}

/** Liste commune au tableau de bord et à la page de gestion : gravité, poste, date, statut et accès au détail. */
export function AlertList({ alerts, onOpen, emptyText, compact = false }: AlertListProps) {
  if (alerts.length === 0) {
    return <p className={styles.empty}>{emptyText ?? 'Aucune alerte ne correspond aux filtres choisis.'}</p>
  }

  return (
    <div className={`${styles.alertList} ${compact ? styles.alertListCompact : ''}`}>
      {!compact && (
        <div className={styles.alertHead} aria-hidden>
          <span>Gravité</span>
          <span>Alerte</span>
          <span>Poste</span>
          <span>Détectée</span>
          <span>Statut</span>
          <span />
        </div>
      )}
      {alerts.map((alert) => (
        <article
          key={alert.id}
          className={`${styles.alertRow} ${styles[`sev_${alert.severity}`]} ${alert.status === 'RESOLUE' ? styles.alertResolved : ''}`}
        >
          <div className={styles.alertSeverity}>
            <Badge tone={SEVERITY_TONE[alert.severity]} size="sm">
              {alert.severityLabel}
            </Badge>
            <span className={styles.severityBar} aria-hidden />
          </div>
          <div className={styles.alertMain}>
            <button type="button" className={styles.alertTitle} onClick={() => onOpen(alert.id)}>
              {alert.title}
            </button>
            <p className={styles.alertDescription}>{alert.description.replace(/\s+/g, ' ')}</p>
            <div className={styles.alertMeta}>
              <span>{alert.ruleLabel}</span>
              <span>{alert.siteName}</span>
              {alert.escalatedAt && <span className={styles.escalated}>Relancée</span>}
            </div>
            {compact && (
              <div className={styles.compactMeta}>
                <span>{alert.postName ?? 'Poste non précisé'}</span>
                <time dateTime={alert.detectedAt}>{formatDateTime(alert.detectedAt)}</time>
                <Badge tone={STATUS_TONE[alert.status]} size="sm">{alert.statusLabel}</Badge>
              </div>
            )}
          </div>
          <div className={styles.alertPost}>{alert.postName ?? '—'}</div>
          <time className={styles.alertDate} dateTime={alert.detectedAt}>
            {formatDateTime(alert.detectedAt)}
          </time>
          <div className={styles.alertStatus}>
            <Badge tone={STATUS_TONE[alert.status]} size="sm">
              {alert.statusLabel}
            </Badge>
          </div>
          <div className={styles.alertAction}>
            <Button variant="outline" className={styles.smallButton} onClick={() => onOpen(alert.id)}>
              Détails
            </Button>
          </div>
        </article>
      ))}
    </div>
  )
}
