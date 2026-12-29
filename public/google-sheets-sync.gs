/**
 * SECURITEC Google Sheets synchronization
 * 1. Collez ce fichier dans Extensions → Apps Script.
 * 2. Configurez les propriétés du script : API_BASE_URL, SYNC_KEY et SECURITEC_SHEET_ID.
 * 3. Exécutez setupTriggers une fois.
 */

function setupTriggers() {
  const properties = PropertiesService.getScriptProperties()
  const activeSpreadsheet = SpreadsheetApp.getActiveSpreadsheet()
  const spreadsheetId = activeSpreadsheet?.getId() || properties.getProperty('GOOGLE_SPREADSHEET_ID')
  if (!spreadsheetId) throw new Error('Impossible de trouver le classeur. Ajoutez GOOGLE_SPREADSHEET_ID dans les propriétés du script.')

  const triggers = ScriptApp.getProjectTriggers()
  for (const trigger of triggers) {
    const handler = trigger.getHandlerFunction()
    if (['syncFromApp', 'reconcileGoogleSheets', 'handleSheetEdit', 'handleSheetChange', 'onEdit', 'onSheetChange', 'syncToApp'].includes(handler)) {
      ScriptApp.deleteTrigger(trigger)
    }
  }

  ScriptApp.newTrigger('handleSheetEdit')
    .forSpreadsheet(spreadsheetId)
    .onEdit()
    .create()

  ScriptApp.newTrigger('handleSheetChange')
    .forSpreadsheet(spreadsheetId)
    .onChange()
    .create()

  ScriptApp.newTrigger('syncFromApp')
    .timeBased()
    .everyMinutes(1)
    .create()

  ScriptApp.newTrigger('reconcileGoogleSheets')
    .timeBased()
    .everyMinutes(1)
    .create()

  Logger.log('Déclencheurs SECURITEC installés pour le classeur ' + spreadsheetId)
}

function config() {
  const properties = PropertiesService.getScriptProperties();
  return {
    apiBaseUrl: properties.getProperty('API_BASE_URL') || 'https://securitec-backend.onrender.com/api',
    syncKey: properties.getProperty('SYNC_KEY') || '',
    sheetId: properties.getProperty('SECURITEC_SHEET_ID') || '',
    sheetMap: JSON.parse(properties.getProperty('SHEET_SYNC_MAP') || '{}'),
  };
}

function getSpreadsheet() {
  const activeSpreadsheet = SpreadsheetApp.getActiveSpreadsheet()
  if (activeSpreadsheet) return activeSpreadsheet
  const spreadsheetId = PropertiesService.getScriptProperties().getProperty('GOOGLE_SPREADSHEET_ID')
  if (!spreadsheetId) throw new Error('Ajoutez GOOGLE_SPREADSHEET_ID dans les propriétés du script.')
  return SpreadsheetApp.openById(spreadsheetId)
}

function headersAndHeaderRow(sheet) {
  const lastColumn = Math.min(sheet.getMaxColumns(), 60);
  let bestRow = 1;
  let bestHeaders = [];
  for (let row = 1; row <= 15; row++) {
    const headers = sheet.getRange(row, 1, 1, lastColumn).getDisplayValues()[0];
    const count = headers.filter((value) => String(value).trim()).length;
    if (count > bestHeaders.filter((value) => String(value).trim()).length) {
      bestRow = row;
      bestHeaders = headers;
    }
  }
  return { row: bestRow, headers: bestHeaders.map((value) => String(value).trim()) };
}

function normalizeHeader(value) {
  return String(value ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim()
}

function sheetIdForTab(cfg, sheet) {
  const mappedId = cfg.sheetMap[String(sheet.getSheetId())]
  if (mappedId) return mappedId
  if (cfg.sheetId && Object.keys(cfg.sheetMap).length === 0) {
    const target = getSyncTarget(cfg, cfg.sheetId)
    if (normalizeHeader(sheet.getName()) === normalizeHeader(target.sheetName)) return cfg.sheetId
  }
  return null
}

function getSyncTarget(cfg, sheetId) {
  const response = UrlFetchApp.fetch(cfg.apiBaseUrl.replace(/\/$/, '') + `/google-sheets-sync/${encodeURIComponent(sheetId)}/sheet`, {
    method: 'get',
    headers: { 'x-securitec-sync-key': cfg.syncKey },
    muteHttpExceptions: true,
  })
  if (response.getResponseCode() >= 300) throw new Error(`Erreur SECURITEC ${response.getResponseCode()} (feuille ${sheetId}): ${response.getContentText()}`)
  return JSON.parse(response.getContentText())
}

function validateSyncTarget(cfg, sourceSheet, sheetId) {
  const target = getSyncTarget(cfg, sheetId)
  if (normalizeHeader(sourceSheet.getName()) !== normalizeHeader(target.sheetName)) {
    throw new Error(`Mauvaise destination : l’onglet Google « ${sourceSheet.getName()} » ne correspond pas à la feuille SECURITEC « ${target.sheetName} ». Vérifiez SECURITEC_SHEET_ID.`)
  }
  const sourceHeaders = new Set(headersAndHeaderRow(sourceSheet).headers.map(normalizeHeader).filter(Boolean))
  // Seuls les en-têtes obligatoires bloquent : les colonnes facultatives absentes de l’onglet restent simplement vides.
  // Si le backend ne fournit pas requiredHeaders (ancienne version), on ne bloque pas ici : la validation des colonnes obligatoires se fait à l’enregistrement de chaque ligne.
  const requiredHeaders = Array.isArray(target.requiredHeaders) ? target.requiredHeaders : []
  const missing = requiredHeaders.filter((header) => !sourceHeaders.has(normalizeHeader(header)))
  if (missing.length) throw new Error(`En-têtes absents dans Google Sheets : ${missing.join(', ')}. Aucune ligne n’a été envoyée.`)
  return target
}

function syncRowToApp(cfg, sourceSheet, rowIndex, sheetId, headerInfo) {
  const lastColumn = headerInfo.headers.reduce((last, value, index) => String(value).trim() ? index + 1 : last, 0)
  if (lastColumn === 0) return
  const values = sourceSheet.getRange(rowIndex, 1, 1, lastColumn).getDisplayValues()[0]
  syncPost(cfg, `/google-sheets-sync/${encodeURIComponent(sheetId)}/row`, {
    action: values.every((value) => !String(value).trim()) ? 'delete' : 'upsert',
    rowIndex, gid: String(sourceSheet.getSheetId()), sheetName: sourceSheet.getName(), headers: headerInfo.headers, values,
  })
}

function handleSheetEdit(event) {
  const lock = LockService.getDocumentLock();
  if (!lock.tryLock(5000)) return;
  try {
    if (PropertiesService.getScriptProperties().getProperty('SYNC_FROM_APP') === '1') return;
    const cfg = config();
    const sheet = event.range.getSheet();
    const sheetId = sheetIdForTab(cfg, sheet)
    if (!cfg.syncKey || !sheetId) return
    validateSyncTarget(cfg, sheet, sheetId)
    const headerInfo = headersAndHeaderRow(sheet);
    const firstRow = event.range.getRow();
    const lastRow = firstRow + event.range.getNumRows() - 1;
    if (lastRow <= headerInfo.row) return;
    const headers = headerInfo.headers;
    for (let rowIndex = Math.max(firstRow, headerInfo.row + 1); rowIndex <= lastRow; rowIndex += 1) {
      syncRowToApp(cfg, sheet, rowIndex, sheetId, headerInfo)
    }
    saveSheetSnapshot(sheet, headerInfo)
  } finally {
    lock.releaseLock();
  }
}

function handleSheetChange(event) {
  if (PropertiesService.getScriptProperties().getProperty('SYNC_FROM_APP') === '1') return
  Logger.log('Changement structurel Google Sheets (' + (event?.changeType || 'inconnu') + '), réconciliation lancée.')
  reconcileGoogleSheets()
}

function sheetSnapshotKey(sheet) { return `SHEET_SNAPSHOT_${sheet.getSheetId()}` }

function sheetSnapshot(sheet, headerInfo) {
  const lastRow = sheet.getLastRow()
  const lastColumn = headerInfo.headers.reduce((last, value, index) => String(value).trim() ? index + 1 : last, 0)
  const rows = lastRow >= headerInfo.row && lastColumn > 0 ? sheet.getRange(headerInfo.row, 1, lastRow - headerInfo.row + 1, lastColumn).getDisplayValues() : []
  return { hash: Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, JSON.stringify(rows))), lastRow }
}

function saveSheetSnapshot(sheet, headerInfo) {
  PropertiesService.getScriptProperties().setProperty(sheetSnapshotKey(sheet), JSON.stringify(sheetSnapshot(sheet, headerInfo)))
}

function syncSheetToApp(cfg, sheet, force) {
  const sheetId = sheetIdForTab(cfg, sheet)
  if (!sheetId) return 0
  const headerInfo = headersAndHeaderRow(sheet)
  const target = validateSyncTarget(cfg, sheet, sheetId)
  const next = sheetSnapshot(sheet, headerInfo)
  const stored = JSON.parse(PropertiesService.getScriptProperties().getProperty(sheetSnapshotKey(sheet)) || '{}')
  if (!force && stored.hash === next.hash) return 0
  const firstDataRow = headerInfo.row + 1
  let sent = 0
  for (let rowIndex = firstDataRow; rowIndex <= next.lastRow; rowIndex += 1) {
    syncRowToApp(cfg, sheet, rowIndex, sheetId, headerInfo)
    sent += 1
  }
  for (let rowIndex = Math.max(firstDataRow, next.lastRow + 1); rowIndex <= Number(stored.lastRow || firstDataRow - 1); rowIndex += 1) {
    syncPost(cfg, `/google-sheets-sync/${encodeURIComponent(sheetId)}/row`, { action: 'delete', rowIndex, gid: String(sheet.getSheetId()), sheetName: sheet.getName(), headers: target.headers, values: [] })
  }
  PropertiesService.getScriptProperties().setProperty(sheetSnapshotKey(sheet), JSON.stringify(next))
  return sent
}

function reconcileGoogleSheets() {
  const lock = LockService.getDocumentLock()
  if (!lock.tryLock(5000)) return
  try {
    const cfg = config()
    if (!cfg.syncKey) throw new Error('Configurez SYNC_KEY dans les propriétés du script.')
    let sent = 0
    for (const sheet of getSpreadsheet().getSheets()) {
      try {
        sent += syncSheetToApp(cfg, sheet, false)
      } catch (error) {
        Logger.log(`Onglet « ${sheet.getName()} » ignoré : ${error.message}`)
      }
    }
    Logger.log(`${sent} ligne(s) vérifiée(s)/envoyée(s) vers SECURITEC.`)
  } finally { lock.releaseLock() }
}

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('SECURITEC')
    .addItem('Associer cet onglet à une feuille SECURITEC', 'configureCurrentSheet')
    .addItem('Resynchroniser cet onglet vers l’application', 'syncExistingRowsToApp')
    .addToUi()
}

function configureCurrentSheet() {
  const ui = SpreadsheetApp.getUi()
  const sheet = getSpreadsheet().getActiveSheet()
  const response = ui.prompt('Association SECURITEC', `Saisissez l’UUID SECURITEC correspondant à l’onglet « ${sheet.getName()} » :`, ui.ButtonSet.OK_CANCEL)
  if (response.getSelectedButton() !== ui.Button.OK) return
  const sheetId = String(response.getResponseText() || '').trim()
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(sheetId)) throw new Error('UUID SECURITEC invalide.')
  const properties = PropertiesService.getScriptProperties()
  const map = JSON.parse(properties.getProperty('SHEET_SYNC_MAP') || '{}')
  map[String(sheet.getSheetId())] = sheetId
  properties.setProperty('SHEET_SYNC_MAP', JSON.stringify(map))
  validateSyncTarget(config(), sheet, sheetId)
  Logger.log(`Onglet « ${sheet.getName()} » associé à la feuille SECURITEC ${sheetId}.`)
}

/** Envoie à SECURITEC toutes les lignes déjà présentes dans l’onglet actif. */
function syncExistingRowsToApp() {
  const lock = LockService.getDocumentLock()
  if (!lock.tryLock(5000)) throw new Error('Une synchronisation est déjà en cours. Réessayez dans quelques secondes.')
  try {
    const cfg = config()
    if (!cfg.syncKey || (!cfg.sheetId && Object.keys(cfg.sheetMap).length === 0)) throw new Error('Configurez SYNC_KEY et SHEET_SYNC_MAP dans les propriétés du script.')
    let synced = 0
    for (const sheet of getSpreadsheet().getSheets()) {
      try {
        synced += syncSheetToApp(cfg, sheet, true)
      } catch (error) {
        Logger.log(`Onglet « ${sheet.getName()} » ignoré : ${error.message}`)
      }
    }
    Logger.log(`${synced} ligne(s) resynchronisée(s) vers SECURITEC.`)
  } finally {
    lock.releaseLock()
  }
}

function syncPost(cfg, path, payload) {
  const response = UrlFetchApp.fetch(cfg.apiBaseUrl.replace(/\/$/, '') + path, {
    method: 'post',
    contentType: 'application/json',
    headers: { 'x-securitec-sync-key': cfg.syncKey },
    payload: JSON.stringify(payload),
    muteHttpExceptions: true,
  });
  const status = response.getResponseCode();
  if (status >= 300) throw new Error(`Erreur SECURITEC ${status}: ${response.getContentText()}`);
  return JSON.parse(response.getContentText());
}

function syncFromApp() {
  const lock = LockService.getDocumentLock();
  if (!lock.tryLock(5000)) return;
  try {
    const cfg = config();
    if (!cfg.syncKey) throw new Error('Configurez SYNC_KEY dans les propriétés du script.')
    const spreadsheet = getSpreadsheet();
    const mappedTabs = Object.keys(cfg.sheetMap).length ? Object.entries(cfg.sheetMap) : (cfg.sheetId ? [[null, cfg.sheetId]] : [])
    if (mappedTabs.length === 0) throw new Error('Configurez SHEET_SYNC_MAP dans les propriétés du script.')
    const properties = PropertiesService.getScriptProperties()
    properties.setProperty('SYNC_FROM_APP', '1')
    try {
      // Priorité Google Sheets en cas de conflit : importer d’abord les changements non rapprochés.
      for (const candidate of spreadsheet.getSheets()) {
        try {
          syncSheetToApp(cfg, candidate, false)
        } catch (error) {
          Logger.log(`Onglet « ${candidate.getName()} » ignoré : ${error.message}`)
        }
      }
      for (const [gid, sheetId] of mappedTabs) {
        try {
          const data = getSyncTarget(cfg, sheetId)
          const sheet = gid ? spreadsheet.getSheets().find((candidate) => String(candidate.getSheetId()) === String(gid)) : spreadsheet.getSheetByName(data.sheetName)
          if (!sheet) throw new Error(`Onglet Google introuvable pour « ${data.sheetName} » (gid ${gid}).`)
          if (normalizeHeader(sheet.getName()) !== normalizeHeader(data.sheetName)) throw new Error(`L’onglet « ${sheet.getName()} » ne correspond pas à « ${data.sheetName} »; vérifiez SHEET_SYNC_MAP.`)
          const width = data.headers.length
          if (width === 0) continue
          sheet.clearContents()
          sheet.getRange(1, 1, 1, width).setValues([data.headers])
          if (data.rows.length > 0) sheet.getRange(2, 1, data.rows.length, width).setValues(data.rows)
          if (data.rowIds?.length) {
            const rowsToMark = data.rowIds.map((rowId, index) => ({ rowId, rowIndex: index + 2 }))
            syncPost(cfg, `/google-sheets-sync/${encodeURIComponent(sheetId)}/mark`, { gid: String(sheet.getSheetId()), sheetName: sheet.getName(), rows: rowsToMark })
          }
          saveSheetSnapshot(sheet, headersAndHeaderRow(sheet))
        } catch (error) {
          Logger.log(`Association ${gid || 'SECURITEC_SHEET_ID'} → ${sheetId} ignorée : ${error.message}`)
        }
      }
    } finally {
      properties.deleteProperty('SYNC_FROM_APP')
    }
  } finally {
    lock.releaseLock();
  }
}

function setupSync() {
  const ui = SpreadsheetApp.getUi()
  const properties = PropertiesService.getScriptProperties()

  const apiResponse = ui.prompt('Configuration SECURITEC', 'URL publique du backend se terminant par /api :', ui.ButtonSet.OK_CANCEL)
  if (apiResponse.getSelectedButton() !== ui.Button.OK) return
  const apiBaseUrl = String(apiResponse.getResponseText() || '').trim().replace(/\/$/, '')
  if (!/^https:\/\//i.test(apiBaseUrl)) {
    ui.alert('URL invalide', 'Utilisez une URL HTTPS, par exemple https://domaine/api.', ui.ButtonSet.OK)
    return
  }

  const keyResponse = ui.prompt('Jeton de synchronisation', 'Collez la valeur GOOGLE_SHEETS_SYNC_KEY :', ui.ButtonSet.OK_CANCEL)
  if (keyResponse.getSelectedButton() !== ui.Button.OK) return
  const syncKey = String(keyResponse.getResponseText() || '').trim()
  if (!syncKey) return

  const sheetResponse = ui.prompt('Feuille SECURITEC', 'Collez l’identifiant UUID de la feuille SECURITEC :', ui.ButtonSet.OK_CANCEL)
  if (sheetResponse.getSelectedButton() !== ui.Button.OK) return
  const sheetId = String(sheetResponse.getResponseText() || '').trim()
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(sheetId)) {
    ui.alert('Identifiant invalide', 'Utilisez l’identifiant UUID de la feuille SECURITEC.', ui.ButtonSet.OK)
    return
  }

  properties.setProperties({ API_BASE_URL: apiBaseUrl, SYNC_KEY: syncKey, SECURITEC_SHEET_ID: sheetId }, false)
  setupTriggers()
  ui.alert('Configuration enregistrée', 'La synchronisation est configurée. Exécutez testSync pour vérifier.', ui.ButtonSet.OK)
}

function testSync() {
  const cfg = config()
  const ui = SpreadsheetApp.getUi()
  if (!cfg.syncKey || !cfg.sheetId) {
    ui.alert('Configuration incomplète', 'Exécutez setupSync une première fois.', ui.ButtonSet.OK)
    return
  }
  try {
    const response = UrlFetchApp.fetch(cfg.apiBaseUrl + `/google-sheets-sync/${encodeURIComponent(cfg.sheetId)}/sheet`, {
      method: 'get', headers: { 'x-securitec-sync-key': cfg.syncKey }, muteHttpExceptions: true,
    })
    if (response.getResponseCode() >= 300) throw new Error(response.getContentText())
    ui.alert('Connexion réussie', 'Le backend et la feuille SECURITEC sont accessibles.', ui.ButtonSet.OK)
  } catch (error) {
    ui.alert('Échec de connexion', String(error), ui.ButtonSet.OK)
  }
}
