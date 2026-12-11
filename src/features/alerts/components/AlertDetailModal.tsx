import { useEffect, useState } from 'react'
import { Badge, Button, Modal, TextArea } from '../../../components/ui'
import { formatDateTime } from '../../dashboard/utils/format'
import { acknowledgeAlert, commentAlert, fetchAlertDetail, resolveAlert } from '../services/alerts'
import { SEVERITY_TONE, STATUS_TONE } from '../constants'
import type { AlertDetail } from '../types'
import styles from '../pages/Alerts.module.css'

const ACTION_LABELS: Record<string, string> = {
  DETECTION: 'Détection automatique',
  NOTIFICATION: 'Notification envoyée',
  ESCALADE: 'Escalade automatique',
  PRISE_EN_CHARGE: 'Prise en charge',
  RESOLUTION: 'Résolution',
  COMMENTAIRE: 'Commentaire',
  RELANCE: 'Relance / règle particulière',
}

const DELIVERY_TONE: Record<string, 'success' | 'warning' | 'danger' | 'info' | 'neutral'> = {
  LIVRE: 'success',
  ENVOYE: 'success',
  SIMULE: 'info',
  EN_ATTENTE: 'warning',
  ECHEC: 'danger',
  NON_CONFIGURE: 'neutral',
}

interface AlertDetailModalProps {
  alertId: string | null
  open: boolean
  canUpdate: boolean
  onClose: () => void
  onChanged: () => void
}

export function AlertDetailModal({ alertId, open, canUpdate, onClose, onChanged }: AlertDetailModalProps) {
  const [detail, setDetail] = useState<AlertDetail | null>(null)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [comment, setComment] = useState('')
  const [resolution, setResolution] = useState('')

  useEffect(() => {
    if (!open || !alertId) return
    let cancelled = false
    const run = async () => {
      setLoading(true)
      setError('')
      setDetail(null)
      setComment('')
      setResolution('')
      try {
        const loaded = await fetchAlertDetail(alertId)
        if (!cancelled) setDetail(loaded)
      } catch (failure) {
        if (!cancelled) setError(failure instanceof Error ? failure.message : 'Chargement impossible.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void run()
    return () => {
      cancelled = true
    }
  }, [open, alertId])

  const reload = async () => {
    if (!alertId) return
    const loaded = await fetchAlertDetail(alertId)
    setDetail(loaded)
    onChanged()
  }

  const run = async (task: () => Promise<unknown>) => {
    setSaving(true)
    setError('')
    try {
      await task()
      await reload()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Action impossible.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title={detail ? detail.title : 'Détail de l’alerte'} open={open} onClose={onClose} width={860}>
      {loading && <p className={styles.empty}>Chargement de l’alerte...</p>}
      {error && <p className={styles.inlineError}>{error}</p>}
      {detail && (
        <div className={styles.detailLayout}>
          <div className={styles.detailMain}>
            <div className={styles.badgeRow}>
              <Badge tone={SEVERITY_TONE[detail.severity]} size="sm">{detail.severityLabel}</Badge>
              <Badge tone={STATUS_TONE[detail.status]} size="sm">{detail.statusLabel}</Badge>
              <Badge tone="neutral" size="sm">{detail.ruleLabel}</Badge>
              {detail.escalatedAt && <Badge tone="danger" size="sm">Escaladée</Badge>}
            </div>
            <p className={styles.detailText}>{detail.description}</p>

            <dl className={styles.detailMeta}>
              <div><dt>Site</dt><dd>{detail.siteName ?? '—'}</dd></div>
              <div><dt>Poste concerné</dt><dd>{detail.postName ?? '—'}</dd></div>
              <div><dt>Détectée le</dt><dd>{formatDateTime(detail.detectedAt)}</dd></div>
              <div><dt>Événement</dt><dd>{formatDateTime(detail.occurredAt)}</dd></div>
              <div><dt>Prise en charge</dt><dd>{detail.acknowledgedAt ? `${formatDateTime(detail.acknowledgedAt)} · ${detail.acknowledgedBy ?? ''}` : 'En attente'}</dd></div>
              <div><dt>Résolution</dt><dd>{detail.resolvedAt ? `${formatDateTime(detail.resolvedAt)} · ${detail.resolvedBy ?? ''}` : '—'}</dd></div>
            </dl>

            {canUpdate && detail.status !== 'RESOLUE' && (
              <div className={styles.detailActions}>
                {detail.status === 'NOUVELLE' && (
                  <Button variant="primary" disabled={saving} onClick={() => run(() => acknowledgeAlert(detail.id))}>
                    {saving ? 'Enregistrement...' : 'Prendre en charge'}
                  </Button>
                )}
                <div className={styles.resolveBox}>
                  <TextArea
                    label="Note de résolution (facultative)"
                    value={resolution}
                    maxLength={2000}
                    disabled={saving}
                    onChange={(event) => setResolution(event.target.value)}
                  />
                  <Button variant="secondary" disabled={saving} onClick={() => run(() => resolveAlert(detail.id, resolution.trim()))}>
                    Marquer comme résolue
                  </Button>
                </div>
              </div>
            )}

            <h4 className={styles.sideTitle}>Historique des actions</h4>
            <ol className={styles.timeline}>
              {detail.actions.length === 0 && <li className={styles.muted}>Aucune action enregistrée.</li>}
              {detail.actions.map((action) => (
                <li key={action.id}>
                  <span className={styles.timelineDot} aria-hidden />
                  <div>
                    <strong>{ACTION_LABELS[action.type] ?? action.type}</strong>
                    <time dateTime={action.createdAt}>{formatDateTime(action.createdAt)} · {action.actor}</time>
                    <p>{action.message}</p>
                  </div>
                </li>
              ))}
            </ol>

            <h4 className={styles.sideTitle}>Commentaire de suivi</h4>
            <div className={styles.commentForm}>
              <TextArea
                label="Ajouter une précision"
                value={comment}
                maxLength={2000}
                disabled={saving}
                onChange={(event) => setComment(event.target.value)}
              />
              <Button
                variant="outline"
                disabled={saving || !comment.trim()}
                onClick={() =>
                  run(async () => {
                    await commentAlert(detail.id, comment.trim())
                    setComment('')
                  })
                }
              >
                Ajouter le commentaire
              </Button>
            </div>
          </div>

          <aside className={styles.detailSide}>
            <h4 className={styles.sideTitle}>Journal des notifications ({detail.notifications.length})</h4>
            <div className={styles.notificationList}>
              {detail.notifications.length === 0 && <p className={styles.muted}>Aucune notification pour cette alerte.</p>}
              {detail.notifications.map((log) => (
                <div key={log.id} className={styles.notificationItem}>
                  <div className={styles.notificationHead}>
                    <Badge tone={DELIVERY_TONE[log.status] ?? 'neutral'} size="sm">{log.statusLabel}</Badge>
                    <span>{log.channelLabel}</span>
                    <time dateTime={log.createdAt}>{formatDateTime(log.createdAt)}</time>
                  </div>
                  <strong>{log.recipientName}</strong>
                  <span className={styles.notificationMeta}>
                    {log.recipientKindLabel}
                    {log.recipientAddress ? ` · ${log.recipientAddress}` : ''}
                    {log.simulated ? ' · simulation' : ''}
                  </span>
                  {log.error && <em className={styles.notificationError}>{log.error}</em>}
                  <span className={styles.notificationAck}>
                    {log.acknowledgedAt ? `Prise en charge accusée le ${formatDateTime(log.acknowledgedAt)}` : 'Accusé de prise en charge en attente'}
                  </span>
                </div>
              ))}
            </div>
            <p className={styles.sideNote}>
              Chaque message contient un lien d’accès direct à cette anomalie dans le dashboard.
            </p>
          </aside>
        </div>
      )}
    </Modal>
  )
}
