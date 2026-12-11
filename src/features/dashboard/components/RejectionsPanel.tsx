import { useEffect, useMemo, useState } from 'react'
import { Button, Icon } from '../../../components/ui'
import { fetchRejections } from '../services/dashboard'
import type { ImportRejection, RejectionsResponse } from '../types'
import { formatDateTime } from '../utils/format'
import styles from '../pages/Dashboard.module.css'

interface RejectionsPanelProps {
  siteId: string
  onOpenReports: () => void
}

export function RejectionsPanel({ siteId, onOpenReports }: RejectionsPanelProps) {
  const [data, setData] = useState<RejectionsResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [post, setPost] = useState('')
  const [search, setSearch] = useState('')

  useEffect(() => {
    let cancelled = false
    const run = async () => {
      setLoading(true)
      setError('')
      try {
        const loaded = await fetchRejections(siteId)
        if (!cancelled) setData(loaded)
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
  }, [siteId])

  const posts = useMemo(() => {
    const seen = new Map<string, string>()
    for (const rejection of data?.rejections ?? []) if (rejection.postId && rejection.postName) seen.set(rejection.postId, rejection.postName)
    return [...seen.entries()].map(([id, name]) => ({ id, name }))
  }, [data])

  const filtered = (data?.rejections ?? [])
    .filter((rejection) => !post || rejection.postId === post)
    .filter((rejection) => {
      if (!search.trim()) return true
      const text = `${rejection.sheetName} ${rejection.sourceSheetName ?? ''} ${rejection.reason} ${Object.values(rejection.rawData).join(' ')}`
      return text.toLowerCase().includes(search.trim().toLowerCase())
    })

  return (
    <div className={styles.tabPanel}>
      <div className={styles.sectionHead}>
        <div>
          <h2>Rejets d’import</h2>
          <p>Lignes refusées lors des imports Google Sheets : elles sont conservées avec leur motif pour être corrigées puis réimportées.</p>
        </div>
        <Button variant="outline" className={styles.inlineButton} onClick={onOpenReports}>
          <Icon name="report" size={16} /> Voir les rapports
        </Button>
      </div>

      {error && <p className={styles.inlineError}>{error}</p>}
      {loading && <p className={styles.empty}>Chargement des rejets...</p>}
      {data && !loading && (
        <>
          <div className={styles.rejectionStats}>
            <article className={styles.statCard}>
              <span>Total conservé</span>
              <strong>{data.total}</strong>
              <small>{data.total > 200 ? '200 derniers affichés' : 'Tous les rejets affichés'}</small>
            </article>
            {data.bySheet.slice(0, 4).map((entry) => (
              <article key={entry.name} className={styles.statCard}>
                <span>{entry.name}</span>
                <strong>{entry.count}</strong>
                <small>rejet{entry.count > 1 ? 's' : ''} sur la période affichée</small>
              </article>
            ))}
          </div>

          <div className={styles.filterBar}>
            <label className={styles.searchField}>
              <Icon name="eye" size={16} />
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Rechercher un motif, une feuille, une valeur..." />
            </label>
            <select className={styles.compactSelect} value={post} onChange={(event) => setPost(event.target.value)} aria-label="Filtrer par poste">
              <option value="">Tous les postes</option>
              {posts.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.name}
                </option>
              ))}
            </select>
          </div>

          {filtered.length === 0 ? (
            <p className={styles.empty}>
              {data.total === 0
                ? "Aucun rejet enregistré. Les prochains imports signaleront ici chaque ligne refusée, avec sa raison et ses valeurs d'origine."
                : 'Aucun rejet ne correspond à la recherche.'}
            </p>
          ) : (
            <div className={styles.rejectionList}>
              {filtered.map((rejection) => (
                <RejectionItem key={rejection.id} rejection={rejection} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}

function RejectionItem({ rejection }: { rejection: ImportRejection }) {
  return (
    <details className={styles.rejectionItem}>
      <summary>
        <span className={styles.rejectionReason}>{rejection.reason}</span>
        <span className={styles.rejectionMeta}>
          {rejection.sheetName} · {rejection.postName ?? 'poste inconnu'} · {formatDateTime(rejection.importedAt)}
          {rejection.importedBy ? ` · ${rejection.importedBy}` : ''}
        </span>
      </summary>
      <div className={styles.rejectionBody}>
        <p className={styles.rejectionSource}>
          {rejection.sourceSheetName ? `Onglet « ${rejection.sourceSheetName} »` : 'Import'}
          {rejection.sourceRowIndex ? ` · ligne ${rejection.sourceRowIndex}` : ''}
        </p>
        {Object.keys(rejection.rawData).length > 0 ? (
          <dl className={styles.rawData}>
            {Object.entries(rejection.rawData).map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className={styles.muted}>Aucune valeur brute conservée.</p>
        )}
      </div>
    </details>
  )
}
