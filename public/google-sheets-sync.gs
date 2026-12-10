/**
 * SECURITEC Google Sheets synchronization
 * 1. Collez ce fichier dans Extensions → Apps Script.
 * 2. Configurez les propriétés du script : API_BASE_URL, SYNC_KEY et SECURITEC_SHEET_ID.
 * 3. Exécutez setupTriggers une fois.
 */

function setupTriggers() {
  const ui = SpreadsheetApp.getUi()
  try {
    const triggers = ScriptApp.getProjectTriggers()
    for (const trigger of triggers) {
      const handler = trigger.getHandlerFunction()
      if (handler === 'syncFromApp' || handler === 'onEdit' || handler === 'onSheetChange' || handler === 'syncToApp') {
        ScriptApp.deleteTrigger(trigger)
      }
    }

    ScriptApp.newTrigger('onEdit')
      .forSpreadsheet(SpreadsheetApp.getActiveSpreadsheet())
      .onEdit()
      .create()

    ScriptApp.newTrigger('syncFromApp')
      .timeBased()
      .everyMinutes(1)
      .create()

    ui.alert('Déclencheurs activés', 'Synchronisation Google Sheets vers SECURITEC : activée. Synchronisation SECURITEC vers Google Sheets : toutes les minutes.', ui.ButtonSet.OK)
  } catch (error) {
    ui.alert('Impossible d’activer les déclencheurs', String(error), ui.ButtonSet.OK)
  }
}

function config() {
  const properties = PropertiesService.getScriptProperties();
  return {
    apiBaseUrl: properties.getProperty('API_BASE_URL') || 'https://votre-domaine/api',
    syncKey: properties.getProperty('SYNC_KEY') || '',
    sheetId: properties.getProperty('SECURITEC_SHEET_ID') || '',
  };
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

function onEdit(event) {
  const lock = LockService.getDocumentLock();
  if (!lock.tryLock(5000)) return;
  try {
    if (PropertiesService.getDocumentProperties().getProperty('SYNC_FROM_APP') === '1') return;
    const cfg = config();
    if (!cfg.syncKey || !cfg.sheetId) throw new Error('Configurez SYNC_KEY et SECURITEC_SHEET_ID.');
    const sheet = event.range.getSheet();
    const headerInfo = headersAndHeaderRow(sheet);
    const rowIndex = event.range.getRow();
    if (rowIndex <= headerInfo.row) return;
    const headers = headerInfo.headers;
    const lastColumn = headers.filter((value) => value).length;
    if (lastColumn === 0) return;
    const values = sheet.getRange(rowIndex, 1, 1, lastColumn).getDisplayValues()[0];
    const allEmpty = values.every((value) => !String(value).trim());
    syncPost(cfg, `/google-sheets-sync/${encodeURIComponent(cfg.sheetId)}/row`, {
      action: allEmpty ? 'delete' : 'upsert',
      rowIndex,
      gid: String(sheet.getSheetId()),
      sheetName: sheet.getName(),
      headers,
      values,
    });
  } finally {
    lock.releaseLock();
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
    if (!cfg.syncKey || !cfg.sheetId) throw new Error('Configurez SYNC_KEY et SECURITEC_SHEET_ID.');
    const response = UrlFetchApp.fetch(cfg.apiBaseUrl.replace(/\/$/, '') + `/google-sheets-sync/${encodeURIComponent(cfg.sheetId)}/sheet`, {
      method: 'get',
      headers: { 'x-securitec-sync-key': cfg.syncKey },
      muteHttpExceptions: true,
    });
    const status = response.getResponseCode();
    if (status >= 300) throw new Error(`Erreur SECURITEC ${status}: ${response.getContentText()}`);
    const data = JSON.parse(response.getContentText());
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    let sheet = spreadsheet.getSheetByName(data.sheetName);
    if (!sheet) sheet = spreadsheet.insertSheet(data.sheetName);
    PropertiesService.getDocumentProperties().setProperty('SYNC_FROM_APP', '1');
    const width = data.headers.length;
    if (width > 0) {
      sheet.clearContents();
      sheet.getRange(1, 1, 1, width).setValues([data.headers]);
      if (data.rows.length > 0) sheet.getRange(2, 1, data.rows.length, width).setValues(data.rows);
      const rowsToMark = (data.rowIds || []).map((rowId, index) => ({ rowId, rowIndex: index + 2 }))
      syncPost(cfg, `/google-sheets-sync/${encodeURIComponent(cfg.sheetId)}/mark`, {
        gid: String(sheet.getSheetId()), sheetName: sheet.getName(), rows: rowsToMark,
      })
    }
  } finally {
    PropertiesService.getDocumentProperties().deleteProperty('SYNC_FROM_APP');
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
