import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Badge, Button, Select, TextField } from '../../../components/ui'
import { fetchGoogleSheetTabs, fetchGoogleSheetsSyncSetup, importAndCreateGoogleSheetTabs, importGoogleSheetTabs } from '../services/sheets'
import { BASE_URL } from '../../../lib/api'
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
  useEffect(() => {
    if (!props.open) return
    const handleKeyDown = (event: KeyboardEvent) => event.key === 'Escape' && props.onClose()
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [props.open, props.onClose])

  if (!props.open) return null

  return (
    <>
      <button type="button" className={styles.mobileBackdrop} onClick={props.onClose} aria-label="Fermer le panneau d’importation" />
      <aside className={styles.panel} role="dialog" aria-modal="false" aria-label="Importer un Google Sheets">
        <header className={styles.panelHeader}>
          <h2>Importer un Google Sheets</h2>
          <button type="button" className={styles.close} onClick={props.onClose} aria-label="Fermer">×</button>
        </header>
        <div className={styles.panelBody}>
          <GoogleSheetsImportForm key={String(props.open)} sheetId={props.sheetId} sheets={props.sheets} posts={props.posts} onClose={props.onClose} onImported={props.onImported} />
        </div>
      </aside>
    </>
  )
}

function GoogleSheetsImportForm({ sheetId, sheets, posts, onClose, onImported }: Omit<GoogleSheetsImportModalProps, 'open'>) {
  const [url, setUrl] = useState('')
  const [tabs, setTabs] = useState<GoogleSheetTab[]>()
  const [existingCount, setExistingCount] = useState(0)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [results, setResults] = useState<ImportedSheetResult[]>()
  const [loading, setLoading] = useState(false)
  const [importing, setImporting] = useState(false)
  const [error, setError] = useState('')
  const [selectedPostId, setSelectedPostId] = useState('')
  const [step, setStep] = useState<'setup' | 'import' | 'select'>('import')
  const [copied, setCopied] = useState(false)

  const normalizeName = (value: string) =>
    value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

  const loadTabs = async (event: FormEvent) => {
    event.preventDefault()
    if (!selectedPostId) {
      setError('Choisissez le poste de garde.')
      return
    }
    setLoading(true)
    setError('')
    setResults(undefined)
    try {
      const loaded = await fetchGoogleSheetTabs(url.trim(), selectedPostId)
      setTabs(loaded.tabs)
      setExistingCount(loaded.existingCount)
      // Seuls les onglets qui ne sont pas encore présents dans ce poste sont proposés.
      setSelected(new Set(loaded.tabs.map((tab) => tab.title)))
      if (loaded.tabs.length === 0) {
        setStep('import')
        setError(loaded.existingCount > 0
          ? 'Toutes les feuilles de ce Google Sheets existent déjà dans ce poste.'
          : 'Ce Google Sheets ne contient aucune feuille.')
      } else {
        setStep('select')
      }
    } catch (failure) {
      setTabs(undefined)
      setExistingCount(0)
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

  const copyScript = async (sheetId?: string) => {
    try {
      const response = await fetch('/google-sheets-sync.gs')
      if (!response.ok) throw new Error('Script introuvable.')
      let script = await response.text()
      if (sheetId) {
        const setup = await fetchGoogleSheetsSyncSetup(sheetId, BASE_URL)
        const isLocalApi = /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(setup.apiBaseUrl)
        script = script
          .replace("properties.getProperty('SYNC_KEY') || ''", `(${JSON.stringify(setup.syncKey)})`)
          .replace("properties.getProperty('SECURITEC_SHEET_ID') || ''", `(${JSON.stringify(setup.sheetId)})`)
        // Depuis un poste local, on conserve l'URL publique par défaut du script : Google ne peut pas joindre localhost.
        if (!isLocalApi) {
          script = script.replace("properties.getProperty('API_BASE_URL') || 'https://securitec-backend.onrender.com/api'", `(${JSON.stringify(setup.apiBaseUrl)})`)
        }
      }
      await navigator.clipboard.writeText(script)
      setCopied(true)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Impossible de copier le script.')
    }
  }

  useEffect(() => {
    if (!selectedPostId && posts?.length) setSelectedPostId(posts[0].id)
  }, [posts, selectedPostId])

  const navigation = (
    <nav className={styles.sideNav} aria-label="Étapes d’importation">
      <button type="button" className={step === 'import' ? styles.navItemActive : styles.navItem} aria-current={step === 'import' ? 'step' : undefined} onClick={() => { setResults(undefined); setError(''); setStep('import') }}>
        <span className={styles.navNumber}>1</span>
        <span><strong>Formulaire d’import</strong><small>Lien Google Sheets</small></span>
      </button>
      <button type="button" className={step === 'select' ? styles.navItemActive : styles.navItem} aria-current={step === 'select' ? 'step' : undefined} disabled={!tabs?.length} onClick={() => { setResults(undefined); setError(''); if (tabs?.length) setStep('select') }}>
        <span className={styles.navNumber}>2</span>
        <span><strong>Sélection des feuilles</strong><small>Choisir les onglets</small></span>
      </button>
      <button type="button" className={step === 'setup' ? styles.navUtilityActive : styles.navUtility} aria-current={step === 'setup' ? 'step' : undefined} onClick={() => { setResults(undefined); setError(''); setStep('setup') }}>
        Guide de synchronisation
      </button>
    </nav>
  )

  if (results) {
    const setupSheetId = results.find((result) => result.status !== 'error' && result.sheetId)?.sheetId

    return (
      <div className={styles.stack}>
        {navigation}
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
          <Button variant="secondary" onClick={() => { setResults(undefined); setTabs(undefined); setExistingCount(0); setSelected(new Set()); setError(''); setStep('import') }}>
            Importer d’autres feuilles
          </Button>
        </div>
        {setupSheetId && (
          <div className={styles.scriptCopy}>
            <p>
              Pour automatiser les importations futures, copiez le script ci-dessous dans le projet Apps Script de votre Google Sheets.
            </p>
            <Button variant="outline" onClick={() => void copyScript(setupSheetId)}>
              Copier le script configuré
            </Button>
          </div>
        )}
      </div>
    )
  }

  if (step === 'setup' && !results) {
    return (
      <div className={styles.stack}>
        {navigation}
        <ol className={styles.steps}>
          <li><strong>Ouvrez Google Sheets</strong><span>Dans le document concerné, cliquez sur Extensions → Apps Script.</span></li>
          <li><strong>Copiez le script SECURITEC</strong><span>Collez tout le contenu téléchargé dans le projet Apps Script, puis sauvegardez.</span></li>
          <li><strong>Configurez les propriétés</strong><span>Ajoutez API_BASE_URL, SYNC_KEY et SECURITEC_SHEET_ID dans les propriétés du projet.</span></li>
          <li><strong>Activez la synchronisation</strong><span>Exécutez setupTriggers une fois et autorisez le script.</span></li>
        </ol>
        {error && <p className={styles.error} role="alert">{error}</p>}
        <div className={styles.actions}>
          <Button variant="outline" onClick={() => void copyScript()}>{copied ? 'Script copié' : 'Copier le script'}</Button>
          <Button onClick={() => { setCopied(false); setError(''); setStep('import') }}>Continuer vers le formulaire</Button>
        </div>
      </div>
    )
  }

  return (
    <div className={styles.stack}>
      {navigation}
      {step === 'import' && posts && posts.length === 0 && <p className={styles.error}>Aucun poste actif disponible pour ce site.</p>}
      {step === 'import' && posts && posts.length > 0 && (
        <Select
          label="Poste de garde"
          value={selectedPostId}
          onChange={(event) => setSelectedPostId(event.target.value)}
          options={posts.map((post) => ({ value: post.id, label: post.name }))}
        />
      )}
      {step === 'select' && tabs && tabs.length > 0 ? (
        <div className={styles.loadedDocument}>
          <span className={styles.documentUrl} title={url}>{url}</span>
          <button
            type="button"
            className={styles.changeDocument}
            onClick={() => {
              setTabs(undefined)
              setExistingCount(0)
              setSelected(new Set())
              setError('')
              setStep('import')
            }}
          >
            Modifier le lien
          </button>
        </div>
      ) : (
        <>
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
        </>
      )}

      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}

      {step === 'select' && tabs && tabs.length > 0 && (
        <>
          <div className={styles.listHead}>
            <strong className={styles.listTitle}>
              {tabs.length} nouvelle{tabs.length > 1 ? 's' : ''} feuille{tabs.length > 1 ? 's' : ''} disponible{tabs.length > 1 ? 's' : ''}
            </strong>
            {existingCount > 0 && <span className={styles.hint}>{existingCount} feuille{existingCount > 1 ? 's' : ''} déjà présente{existingCount > 1 ? 's' : ''} dans ce poste masquée{existingCount > 1 ? 's' : ''}.</span>}
            <div className={styles.listActions}>
              <button type="button" className={styles.link} onClick={() => setSelected(new Set(tabs.map((tab) => tab.title)))} disabled={selected.size === tabs.length}>
                Tout sélectionner <span>({tabs.length})</span>
              </button>
              <button type="button" className={styles.link} onClick={() => setSelected(new Set())} disabled={selected.size === 0}>
                Tout désélectionner
              </button>
            </div>
          </div>

          <ul className={styles.tabs}>
            {tabs.map((tab) => (
              <li key={tab.title}>
                <label className={styles.tabOption}>
                  <input className={styles.tabCheckbox} type="checkbox" checked={selected.has(tab.title)} onChange={() => toggle(tab.title)} />
                  <span className={styles.tabName}>{tab.title}</span>
                </label>
                {tab.hidden && (
                  <Badge tone="neutral" size="sm">
                    Masquée
                  </Badge>
                )}
              </li>
            ))}
          </ul>

          <div className={styles.recap}>
            <strong>Récapitulatif</strong>
            <span className={styles.recapCount}>
              {selectedTabs.length === 0
                ? 'Aucune feuille sélectionnée'
                : `${selectedTabs.length} feuille${selectedTabs.length > 1 ? 's' : ''} sélectionnée${selectedTabs.length > 1 ? 's' : ''}`}
            </span>
            <span className={styles.recapHint}>Seules les feuilles cochées seront importées. Les autres seront ignorées.</span>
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
