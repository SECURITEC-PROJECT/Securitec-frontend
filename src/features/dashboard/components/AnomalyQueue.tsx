import { useMemo, useState } from 'react'
import { Badge, Button } from '../../../components/ui'
import { updateAnomaly } from '../services/dashboard'
import type { AnomalySeverity, AnomalyStatus, DashboardAnomaly } from '../types'
import { formatDateTime } from '../utils/format'
import styles from '../pages/Dashboard.module.css'

interface AnomalyQueueProps {
  anomalies: DashboardAnomaly[]
  postGuardFilterId: string
  canUpdate: boolean
  postFilterName?: string | null
  onOpen: (id: string) => void
  onChanged: () => void
}

const SEVERITY_TONE: Record<AnomalySeverity, 'danger' | 'warning' | 'attention' | 'info'> = {
  CRITIQUE: 'danger',
  MAJEUR: 'warning',
  MINEUR: 'attention',
  INFO: 'info',
}

const STATUS_TONE: Record<AnomalyStatus, 'primary' | 'info' | 'success'> = {
  NOUVELLE: 'primary',
  PRISE_EN_CHARGE: 'info',
  RESOLUE: 'success',
}

const STATUS_FILTERS: { value: '' | AnomalyStatus; label: string }[] = [
  { value: '', label: 'Toutes' },
  { value: 'NOUVELLE', label: 'Nouvelles' },
  { value: 'PRISE_EN_CHARGE', label: 'En cours' },
  { value: 'RESOLUE', label: 'Résolues' },
]

const STATUS_PRIORITY: Record<AnomalyStatus, number> = { NOUVELLE: 0, PRISE_EN_CHARGE: 1, RESOLUE: 2 }
const SEVERITY_PRIORITY: Record<AnomalySeverity, number> = { CRITIQUE: 0, MAJEUR: 1, MINEUR: 2, INFO: 3 }

export function AnomalyQueue({ anomalies, postGuardFilterId, canUpdate, postFilterName, onOpen, onChanged }: AnomalyQueueProps) {
  const [status, setStatus] = useState<'' | AnomalyStatus>('')
  const [severity, setSeverity] = useState<'' | AnomalySeverity>('')
  const [showAll, setShowAll] = useState(false)
  const [busyId, setBusyId] = useState('')
  const [error, setError] = useState('')

  const filtered = useMemo(
    () =>
      anomalies
        .filter((anomaly) => !status || anomaly.status === status)
        .filter((anomaly) => !severity || anomaly.severity === severity)
        .filter((anomaly) => !postGuardFilterId || anomaly.postId === postGuardFilterId)
        .sort(
          (left, right) =>
            STATUS_PRIORITY[left.status] - STATUS_PRIORITY[right.status] ||
            SEVERITY_PRIORITY[left.severity] - SEVERITY_PRIORITY[right.severity] ||
            Number(!left.responsibleId) - Number(!right.responsibleId) ||
            new Date(right.occurredAt).getTime() - new Date(left.occurredAt).getTime(),
        ),
    [anomalies, status, severity, postGuardFilterId],
  )

  const changeStatus = async (anomaly: DashboardAnomaly, next: AnomalyStatus) => {
    setBusyId(anomaly.id)
    setError('')
    try {
      await updateAnomaly(anomaly.id, { status: next })
      onChanged()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Mise à jour impossible.')
    } finally {
      setBusyId('')
    }
  }

  return (
    <div className={styles.panelBody}>
      <div className={styles.queueToolbar}>
        <div className={styles.chips} role="group" aria-label="Filtrer par statut">
          {STATUS_FILTERS.map((filter) => (
            <button
              key={filter.value}
              type="button"
              className={`${styles.filterChip} ${status === filter.value ? styles.filterChipActive : ''}`}
              onClick={() => setStatus(filter.value)}
            >
              {filter.label}
              <span>{filter.value ? anomalies.filter((anomaly) => anomaly.status === filter.value).length : anomalies.length}</span>
            </button>
          ))}
        </div>
        <select
          className={styles.compactSelect}
          value={severity}
          onChange={(event) => setSeverity(event.target.value as '' | AnomalySeverity)}
          aria-label="Filtrer par gravité"
        >
          <option value="">Toutes gravités</option>
          <option value="CRITIQUE">Critique</option>
          <option value="MAJEUR">Majeur</option>
          <option value="MINEUR">Mineur</option>
          <option value="INFO">Info</option>
        </select>
        {filtered.length > 5 && (
          <button type="button" className={styles.moreLink} onClick={() => setShowAll((value) => !value)}>
            {showAll ? 'Réduire' : `Voir toutes (${filtered.length})`}
          </button>
        )}
      </div>

      {error && <p className={styles.inlineError}>{error}</p>}
      {filtered.length === 0 ? (
        <p className={styles.empty}>
          {anomalies.length === 0
            ? postFilterName
              ? `Aucune anomalie suivie pour le poste « ${postFilterName} ».`
              : "Aucune anomalie suivie sur ce site. Les cahiers d'anomalies (feuille dont le nom ou une colonne contient « anomalie » ou « incident ») alimentent automatiquement cette file."
            : 'Aucune anomalie ne correspond aux filtres choisis.'}
        </p>
      ) : (
        <div className={styles.anomalyList}>
          {(showAll ? filtered : filtered.slice(0, 5)).map((anomaly) => (
            <article key={anomaly.id} className={`${styles.anomalyItem} ${anomaly.severity === 'CRITIQUE' ? styles.anomalyCritical : ''}`}>
              <div className={styles.anomalyHead}>
                <div className={styles.anomalyBadges}>
                  <Badge tone={SEVERITY_TONE[anomaly.severity]} size="sm">
                    {anomaly.severityLabel}
                  </Badge>
                  <Badge tone={STATUS_TONE[anomaly.status]} size="sm">
                    {anomaly.statusLabel}
                  </Badge>
                </div>
                <time dateTime={anomaly.occurredAt}>{formatDateTime(anomaly.occurredAt)}</time>
              </div>
              <button type="button" className={styles.anomalyDescription} onClick={() => onOpen(anomaly.id)}>
                {anomaly.nature && <strong>{anomaly.nature.replace(/\s+/g, ' ')} — </strong>}
                {anomaly.description.replace(/\s+/g, ' ')}
              </button>
              <div className={styles.anomalyMeta}>
                <span>{anomaly.postName ?? 'Poste inconnu'}</span>
                {anomaly.location && <span>{anomaly.location.replace(/\s+/g, ' ')}</span>}
                {anomaly.sheetName && <span>{anomaly.sheetName}</span>}
              </div>
              <div className={styles.anomalyFoot}>
                <div className={styles.anomalyFollow}>
                  <span>
                    Responsable : <strong>{anomaly.responsibleName ?? 'non assigné'}</strong>
                  </span>
                  <button type="button" className={styles.commentLink} onClick={() => onOpen(anomaly.id)}>
                    {anomaly.commentCount} commentaire{anomaly.commentCount > 1 ? 's' : ''}
                  </button>
                </div>
                <div className={styles.anomalyActions}>
                  {canUpdate && anomaly.status === 'NOUVELLE' && (
                    <Button variant="outline" className={styles.smallButton} disabled={busyId === anomaly.id} onClick={() => changeStatus(anomaly, 'PRISE_EN_CHARGE')}>
                      Prendre en charge
                    </Button>
                  )}
                  {canUpdate && anomaly.status === 'PRISE_EN_CHARGE' && (
                    <Button variant="secondary" className={styles.smallButton} disabled={busyId === anomaly.id} onClick={() => changeStatus(anomaly, 'RESOLUE')}>
                      Marquer résolue
                    </Button>
                  )}
                  {canUpdate && anomaly.status === 'RESOLUE' && (
                    <Button variant="outline" className={styles.smallButton} disabled={busyId === anomaly.id} onClick={() => changeStatus(anomaly, 'NOUVELLE')}>
                      Rouvrir
                    </Button>
                  )}
                  <Button variant="outline" className={styles.smallButton} onClick={() => onOpen(anomaly.id)}>
                    Suivi
                  </Button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  )
}
