import { useEffect, useState } from 'react'
import { Badge, Button, Modal, Select, TextArea } from '../../../components/ui'
import { addAnomalyComment, fetchAnomalyDetail, updateAnomaly } from '../services/dashboard'
import type { AnomalyDetail, AnomalySeverity, AnomalyStatus } from '../types'
import { formatDateTime } from '../utils/format'
import styles from '../pages/Dashboard.module.css'

interface AnomalyDetailModalProps {
  anomalyId: string | null
  open: boolean
  canUpdate: boolean
  users: { id: string; name: string }[]
  onClose: () => void
  onChanged: () => void
}

const SEVERITY_OPTIONS = [
  { value: 'INFO', label: 'Info' },
  { value: 'MINEUR', label: 'Mineur' },
  { value: 'MAJEUR', label: 'Majeur' },
  { value: 'CRITIQUE', label: 'Critique' },
]

const STATUS_OPTIONS = [
  { value: 'NOUVELLE', label: 'Nouvelle' },
  { value: 'PRISE_EN_CHARGE', label: 'Prise en charge' },
  { value: 'RESOLUE', label: 'Résolue' },
]

const SEVERITY_TONE: Record<AnomalySeverity, 'danger' | 'warning' | 'attention' | 'info'> = {
  CRITIQUE: 'danger',
  MAJEUR: 'warning',
  MINEUR: 'attention',
  INFO: 'info',
}

export function AnomalyDetailModal({ anomalyId, open, canUpdate, users, onClose, onChanged }: AnomalyDetailModalProps) {
  const [detail, setDetail] = useState<AnomalyDetail | null>(null)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [comment, setComment] = useState('')
  const [draft, setDraft] = useState({ status: 'NOUVELLE' as AnomalyStatus, severity: 'MINEUR' as AnomalySeverity, responsibleId: '', measure: '' })

  useEffect(() => {
    if (!open || !anomalyId) return
    let cancelled = false
    const run = async () => {
      setLoading(true)
      setError('')
      setDetail(null)
      setComment('')
      try {
        const loaded = await fetchAnomalyDetail(anomalyId)
        if (cancelled) return
        setDetail(loaded)
        setDraft({
          status: loaded.status,
          severity: loaded.severity,
          responsibleId: loaded.responsibleId ?? '',
          measure: loaded.measure,
        })
      } catch (failure) {
        if (!cancelled) setError(failure instanceof Error ? failure.message : 'Chargement impossible.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    run()
    return () => {
      cancelled = true
    }
  }, [open, anomalyId])

  const reload = async () => {
    if (!anomalyId) return
    const loaded = await fetchAnomalyDetail(anomalyId)
    setDetail(loaded)
    setDraft({ status: loaded.status, severity: loaded.severity, responsibleId: loaded.responsibleId ?? '', measure: loaded.measure })
    onChanged()
  }

  const save = async () => {
    if (!detail) return
    setSaving(true)
    setError('')
    try {
      await updateAnomaly(detail.id, {
        status: draft.status,
        severity: draft.severity,
        responsibleId: draft.responsibleId || null,
        measure: draft.measure,
      })
      await reload()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Enregistrement impossible.')
    } finally {
      setSaving(false)
    }
  }

  const submitComment = async () => {
    if (!detail || !comment.trim()) return
    setSaving(true)
    setError('')
    try {
      await addAnomalyComment(detail.id, comment.trim())
      setComment('')
      await reload()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Commentaire impossible.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title={detail ? `Suivi de l’anomalie · ${detail.postName ?? 'site'}` : 'Suivi de l’anomalie'} open={open} onClose={onClose} width={760}>
      {loading && <p className={styles.empty}>Chargement du suivi...</p>}
      {error && <p className={styles.inlineError}>{error}</p>}
      {detail && (
        <div className={styles.detailLayout}>
          <div className={styles.detailMain}>
            <div className={styles.anomalyBadges}>
              <Badge tone={SEVERITY_TONE[detail.severity]} size="sm">
                {detail.severityLabel}
              </Badge>
              <Badge tone={detail.status === 'RESOLUE' ? 'success' : detail.status === 'PRISE_EN_CHARGE' ? 'info' : 'primary'} size="sm">
                {detail.statusLabel}
              </Badge>
              <span className={styles.detailDate}>{formatDateTime(detail.occurredAt)}</span>
            </div>
            <h3 className={styles.detailTitle}>{detail.nature || 'Anomalie signalée'}</h3>
            <p className={styles.detailText}>{detail.description}</p>
            <dl className={styles.detailMeta}>
              <div>
                <dt>Poste</dt>
                <dd>{detail.postName ?? '—'}</dd>
              </div>
              <div>
                <dt>Feuille source</dt>
                <dd>{detail.sheetName ?? '—'}</dd>
              </div>
              <div>
                <dt>Lieu</dt>
                <dd>{detail.location || '—'}</dd>
              </div>
              <div>
                <dt>Responsable</dt>
                <dd>{detail.responsibleName ?? 'Non assigné'}</dd>
              </div>
              <div>
                <dt>Prise en charge</dt>
                <dd>{detail.acknowledgedAt ? `${formatDateTime(detail.acknowledgedAt)} · ${detail.acknowledgedBy ?? ''}` : '—'}</dd>
              </div>
              <div>
                <dt>Clôture</dt>
                <dd>{detail.closedAt ? `${formatDateTime(detail.closedAt)} · ${detail.closedBy ?? ''}` : '—'}</dd>
              </div>
            </dl>
            {detail.measure && (
              <div className={styles.detailMeasure}>
                <h4>Mesure à prendre / décision</h4>
                <p>{detail.measure}</p>
              </div>
            )}
            {detail.source && (
              <div className={styles.sourceBox}>
                <h4>
                  Ligne source · {detail.source.sheetName}
                  {detail.source.rowNumber ? ` · ligne ${detail.source.rowNumber}` : ''}
                </h4>
                <dl className={styles.sourceFields}>
                  {detail.source.values.map((field) => (
                    <div key={field.label}>
                      <dt>{field.label}</dt>
                      <dd>{field.value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}
          </div>

          <aside className={styles.detailSide}>
            <h4 className={styles.sideTitle}>Traitement</h4>
            <Select
              label="Statut"
              options={STATUS_OPTIONS}
              value={draft.status}
              disabled={!canUpdate || saving}
              onChange={(event) => setDraft({ ...draft, status: event.target.value as AnomalyStatus })}
            />
            <Select
              label="Gravité"
              options={SEVERITY_OPTIONS}
              value={draft.severity}
              disabled={!canUpdate || saving}
              onChange={(event) => setDraft({ ...draft, severity: event.target.value as AnomalySeverity })}
            />
            <Select
              label="Responsable"
              options={[{ value: '', label: 'Non assigné' }, ...users.map((user) => ({ value: user.id, label: user.name }))]}
              value={draft.responsibleId}
              disabled={!canUpdate || saving}
              onChange={(event) => setDraft({ ...draft, responsibleId: event.target.value })}
            />
            <TextArea
              label="Mesure / décision"
              value={draft.measure}
              disabled={!canUpdate || saving}
              onChange={(event) => setDraft({ ...draft, measure: event.target.value })}
            />
            {canUpdate && (
              <Button variant="primary" disabled={saving} onClick={save}>
                {saving ? 'Enregistrement...' : 'Enregistrer le suivi'}
              </Button>
            )}

            <h4 className={styles.sideTitle}>Commentaires ({detail.commentCount})</h4>
            <div className={styles.commentList}>
              {detail.comments.length === 0 && <p className={styles.muted}>Aucun commentaire pour l’instant.</p>}
              {detail.comments.map((entry) => (
                <div key={entry.id} className={styles.commentItem}>
                  <div>
                    <strong>{entry.author}</strong>
                    <time dateTime={entry.createdAt}>{formatDateTime(entry.createdAt)}</time>
                  </div>
                  <p>{entry.message}</p>
                </div>
              ))}
            </div>
            {canUpdate && (
              <div className={styles.commentForm}>
                <TextArea
                  label="Ajouter un commentaire"
                  value={comment}
                  maxLength={2000}
                  disabled={saving}
                  onChange={(event) => setComment(event.target.value)}
                />
                <Button variant="outline" disabled={saving || !comment.trim()} onClick={submitComment}>
                  Ajouter le commentaire
                </Button>
              </div>
            )}
          </aside>
        </div>
      )}
    </Modal>
  )
}
