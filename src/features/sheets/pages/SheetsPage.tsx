import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { PageHeader } from '../../../components/layout/PageHeader'
import { useCurrentSite } from '../../../components/layout/SiteLayout/useCurrentSite'
import { Icon } from '../../../components/ui'
import { useCurrentUser, usePermissions } from '../../auth'
import { GoogleSheetsImportModal } from '../components/GoogleSheetsImportModal'
import { fetchSiteSheets } from '../services/sheets'
import { fetchPosts } from '../../../services/directories'
import type { Sheet } from '../types'
import type { ApiPost } from '../../../services/directories'
import styles from './SheetPages.module.css'

/** Toutes les feuilles de saisie du site, regroupées par poste de garde. */
export function SheetsPage() {
  const site = useCurrentSite()
  const isAdmin = useCurrentUser().profile === 1
  const { can } = usePermissions()
  const [sheets, setSheets] = useState<Sheet[]>()
  const [error, setError] = useState('')
  const [importing, setImporting] = useState(false)
  const [posts, setPosts] = useState<ApiPost[]>([])
  const [copiedSheetId, setCopiedSheetId] = useState('')

  const copySheetId = async (id: string) => {
    try {
      await navigator.clipboard.writeText(id)
      setCopiedSheetId(id)
      window.setTimeout(() => setCopiedSheetId((current) => current === id ? '' : current), 2000)
    } catch {
      setError('Impossible de copier l’UUID. Vérifiez les autorisations du navigateur.')
    }
  }

  useEffect(() => {
    let cancelled = false
    fetchSiteSheets(site.id)
      .then((loaded) => !cancelled && setSheets(loaded))
      .catch((failure: Error) => {
        if (cancelled) return
        setError(failure.message)
        setSheets([])
      })
    return () => {
      cancelled = true
    }
  }, [site.id])

  useEffect(() => {
    let cancelled = false
    fetchPosts()
      .then((loaded) => !cancelled && setPosts(loaded.filter((post) => post.siteId === site.id && post.actif)))
      .catch(() => !cancelled && setPosts([]))
    return () => { cancelled = true }
  }, [site.id])

  const destinations = (sheets ?? [])
    .filter((sheet) => isAdmin || (can('sheets.create') && sheet.allowCreate))
    .map((sheet) => ({ id: sheet.id, name: sheet.name, postId: sheet.postId }))

  const byPost = new Map<string, Sheet[]>()
  for (const sheet of sheets ?? []) byPost.set(sheet.postName, [...(byPost.get(sheet.postName) ?? []), sheet])

  return (
    <div className={`${styles.page} ${importing ? styles.pageWithImport : ''}`}>
      <PageHeader title="Feuilles de saisie" subtitle={isAdmin ? `Toutes les feuilles de saisie des postes de garde de ${site.name}.` : `Les feuilles de saisie des postes de garde de ${site.name} auxquels vous êtes affecté.`} />
      {error && <p className={styles.error}>{error}</p>}
      {sheets === undefined && <p className={styles.status}>Chargement...</p>}
      {sheets?.length === 0 && !error && (
        <p className={styles.status}>
          Aucune feuille à afficher. Les feuilles de saisie ne sont visibles que par les utilisateurs affectés au poste de garde : vérifiez qu'un poste vous est affecté et qu'il a des feuilles (paramètres du poste, carte « Feuilles de saisie »).
        </p>
      )}
      <GoogleSheetsImportModal
        open={importing}
        sheets={destinations}
        posts={posts.map((post) => ({ id: post.id, name: post.nom }))}
        onClose={() => setImporting(false)}
        onImported={() => {
          fetchSiteSheets(site.id).then(setSheets).catch(() => undefined)
        }}
      />
      <div className={styles.sheetToolbar} data-print="hide">
        <button type="button" className={styles.importButton} onClick={() => setImporting(true)} title="Importer des onglets depuis Google Sheets">
          <Icon name="table" size={18} />
          <span>Importer depuis Google Sheets</span>
        </button>
      </div>
      {[...byPost.entries()].map(([postName, list]) => (
        <section key={postName} className={styles.group}>
          <h2 className={styles.groupTitle}>{postName}</h2>
          <div className={styles.grid}>
            {list.map((sheet) => (
              <article key={sheet.id} className={styles.sheetCard}>
                <Link to={`/sites/${site.id}/feuilles/${sheet.id}`} className={styles.sheetCardLink}>
                  <Icon name="clipboard" size={22} color="#2e9e6a" />
                  <span className={styles.sheetName}>{sheet.name}</span>
                  <small>{sheet.columns.length} colonne{sheet.columns.length > 1 ? 's' : ''}</small>
                </Link>
                {isAdmin && (
                  <button type="button" className={styles.copySheetId} onClick={() => void copySheetId(sheet.id)}>
                    {copiedSheetId === sheet.id ? 'UUID copié' : 'Copier l’UUID SECURITEC'}
                  </button>
                )}
              </article>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
