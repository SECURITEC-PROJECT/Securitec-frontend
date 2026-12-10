import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Badge, Button, Checkbox, Modal, Select, TextField } from '../../../components/ui'
import { fetchGoogleSheetTabs, importAndCreateGoogleSheetTabs, importGoogleSheetTabs } from '../services/sheets'
import type { GoogleSheetImportResult, GoogleSheetImportStatus, GoogleSheetTab } from '../types'
import styles from './GoogleSheetsImportModal.module.css'

const STATUS: Record<GoogleSheetImportStatus, { label: string; tone: 'success' | 'warning' | 'neutral' | 'danger' }> = {
  success: { label: 'Importée', tone: 'success' },
  partial: { label: 'Partielle', tone: 'warning' },
  empty: { label: 'Aucune ligne', tone: 'neutral' },
  error: { label: 'Erreur', tone: 'danger' },
}

interface GoogleSheetsImportPost {
  id: string
  name: string
}

interface GoogleSheetsImportSheet {
  id: string
  name: string
  postId?: string
}

interface GoogleSheetsImportModalProps {
  open: boolean
  sheetId?: string
  sheets?: GoogleSheetsImportSheet[]
  posts?: GoogleSheetsImportPost[]
  onClose: () => void
  /** Appelé après une importation qui a ajouté des lignes, pour rafraîchir le tableau. */
  onImported: () => void
}

/** Résultat affiché : le résultat côté serveur, plus la feuille SECURITEC visée. */
type ImportedSheetResult = GoogleSheetImportResult & { targetName?: string }

/**
 * Import d'un Google Sheets dans la feuille de saisie existante.
 * On colle le lien, on clique sur « Importer » pour voir les onglets, puis on choisit ceux à importer.
 * Les onglets désactivés ne sont jamais lus.
 */
export function GoogleSheetsImportModal(props: GoogleSheetsImportModalProps) {
  return (
    <Modal title="Importer un Google Sheets" open={props.open} onClose={props.onClose} width={640}>
      <GoogleSheetsImportForm key={String(props.open)} sheetId={props.sheetId} sheets={props.sheets} posts={props.posts} onClose={props.onClose} onImported={props.onImported} />
    </Modal>
  )
}

function GoogleSheetsImportForm({ sheetId, sheets, posts, onClose, onImported }: Omit<GoogleSheetsImportModalProps, 'open'>) {
  const [url, setUrl] = useState('')
  const [tabs, setTabs] = useState<GoogleSheetTab[]>()
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [results, setResults] = useState<ImportedSheetResult[]>()
  const [loading, setLoading] = useState(false)
  const [importing, setImporting] = useState(false)
  const [error, setError] = useState('')
  const [selectedPostId, setSelectedPostId] = useState('')

  const normalizeName = (value: string) =>
    value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

  const loadTabs = async (event: FormEvent) => {
    event.preventDefault()
    setLoading(true)
    setError('')
    setResults(undefined)
    try {
      const loaded = await fetchGoogleSheetTabs(url.trim())
      setTabs(loaded.tabs)
      // Toutes les feuilles sont proposées ; l'utilisateur décoche celles à ignorer.
      setSelected(new Set(loaded.tabs.map((tab) => tab.title)))
      if (loaded.tabs.length === 0) setError('Ce Google Sheets ne contient aucune feuille.')
    } catch (failure) {
      setTabs(undefined)
      setSelected(new Set())
      setError(failure instanceof Error ? failure.message : 'Lecture du Google Sheets impossible.')
    } finally {
      setLoading(false)
    }
  }

  const toggle = (title: string) =>
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(title)) next.delete(title)
      else next.add(title)
      return next
    })

  const selectedTabs = (tabs ?? []).filter((tab) => selected.has(tab.title))

  const startImport = async () => {
    if (!tabs || selectedTabs.length === 0) return
    if (!selectedPostId) {
      setError('Choisissez le poste de garde.')
      return
    }
    setImporting(true)
    setError('')
    try {
      const groups = new Map<string, GoogleSheetTab[]>()
      const newTabs: GoogleSheetTab[] = []
      for (const tab of selectedTabs) {
        const target = sheetId ?? sheets?.find((sheet) => sheet.postId === selectedPostId && normalizeName(sheet.name) === normalizeName(tab.title))?.id
        if (!target) {
          newTabs.push(tab)
          continue
        }
        groups.set(target, [...(groups.get(target) ?? []), tab])
      }
      const imported: ImportedSheetResult[] = []
      for (const [target, tabsForTarget] of groups) {
        const resultsForTarget = await importGoogleSheetTabs(target, url.trim(), tabsForTarget)
        const targetName = sheets?.find((sheet) => sheet.id === target)?.name
        imported.push(...resultsForTarget.map((result) => ({ ...result, targetName })))
      }
      if (newTabs.length > 0) {
        const createdResults = await importAndCreateGoogleSheetTabs(selectedPostId, url.trim(), newTabs)
        imported.push(...createdResults)
      }
      setResults(imported)
      if (imported.some((result) => result.imported > 0)) onImported()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "L'importation a échoué.")
    } finally {
      setImporting(false)
    }
  }

  useEffect(() => {
    if (!selectedPostId && posts?.length) setSelectedPostId(posts[0].id)
  }, [posts, selectedPostId])

  if (results) {
    return (
      <div className={styles.stack}>
        <p className={styles.recap}>
          Importation terminée : {results.length} feuille{results.length > 1 ? 's' : ''} traitée{results.length > 1 ? 's' : ''}.
        </p>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Feuille</th>
                <th>Statut</th>
                <th>Importées</th>
                <th>Ignorées</th>
                <th>Rejetées</th>
              </tr>
            </thead>
            <tbody>
              {results.map((result) => (
                <tr key={result.title}>
                  <td>
                    <strong>{result.title}</strong>
                    {result.message && <small className={styles.message}>{result.message}</small>}
                  </td>
                  <td>
                    <Badge tone={STATUS[result.status].tone}>{STATUS[result.status].label}</Badge>
                  </td>
                  <td className={styles.number}>{result.imported}</td>
                  <td className={styles.number}>{result.ignored}</td>
                  <td className={styles.number}>{result.rejected}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className={styles.hint}>
          Les feuilles désélectionnées n’ont pas été lues. Les lignes en double (dans le document ou déjà présentes dans la feuille) sont ignorées.
        </p>
        <div className={styles.actions}>
          <Button variant="outline" onClick={onClose}>
            Fermer
          </Button>
          <Button variant="secondary" onClick={() => setResults(undefined)}>
            Importer d’autres feuilles
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className={styles.stack}>
      {posts && posts.length === 0 && <p className={styles.error}>Aucun poste actif disponible pour ce site.</p>}
      {posts && posts.length > 0 && (
        <Select
          label="Poste de garde"
          value={selectedPostId}
          onChange={(event) => setSelectedPostId(event.target.value)}
          options={posts.map((post) => ({ value: post.id, label: post.name }))}
        />
      )}
      <form className={styles.form} onSubmit={loadTabs}>
        <TextField
          label="Lien du Google Sheets"
          placeholder="https://docs.google.com/spreadsheets/d/…"
          autoFocus
          value={url}
          onChange={(event) => setUrl(event.target.value)}
        />
        <Button type="submit" disabled={loading || !url.trim()}>
          {loading ? 'Lecture…' : 'Importer'}
        </Button>
      </form>
      <p className={styles.hint}>Collez le lien du document, puis cliquez sur « Importer » pour afficher ses feuilles (onglets). Le document doit être partagé en lecture.</p>

      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}

      {tabs && tabs.length > 0 && (
        <>
          <div className={styles.listHead}>
            <strong>
              {tabs.length} feuille{tabs.length > 1 ? 's' : ''} trouvée{tabs.length > 1 ? 's' : ''}
            </strong>
            <div className={styles.listActions}>
              <button type="button" className={styles.link} onClick={() => setSelected(new Set(tabs.map((tab) => tab.title)))}>
                Tout sélectionner
              </button>
              <button type="button" className={styles.link} onClick={() => setSelected(new Set())}>
                Tout désélectionner
              </button>
            </div>
          </div>

          <ul className={styles.tabs}>
            {tabs.map((tab) => (
              <li key={tab.title}>
                <Checkbox label={tab.title} checked={selected.has(tab.title)} onChange={() => toggle(tab.title)} />
                {tab.hidden && (
                  <Badge tone="neutral" size="sm">
                    Masquée
                  </Badge>
                )}
              </li>
            ))}
          </ul>

          <div className={styles.recap}>
            <strong>Récapitulatif :</strong>{' '}
            {selectedTabs.length === 0
              ? 'aucune feuille sélectionnée — sélectionnez au moins une feuille.'
              : `${selectedTabs.length} feuille${selectedTabs.length > 1 ? 's' : ''} sélectionnée${selectedTabs.length > 1 ? 's' : ''} : ${selectedTabs.map((tab) => tab.title).join(', ')}.`}
            <span className={styles.hint}> Seules ces feuilles seront importées ; les autres seront ignorées.</span>
          </div>

          <div className={styles.actions}>
            <Button variant="outline" onClick={onClose}>
              Annuler
            </Button>
            <Button onClick={() => void startImport()} disabled={importing || selectedTabs.length === 0}>
              {importing ? 'Importation…' : "Lancer l'importation"}
            </Button>
          </div>
        </>
      )}
    </div>
  )
}
