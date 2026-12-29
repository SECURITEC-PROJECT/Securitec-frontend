import { useEffect, useState } from 'react'
import { Checkbox, Switch, TextArea, TextField } from '../../../components/ui'
import {
  fetchAlertSettings,
  fetchGlobalAlertSettings,
  saveAlertSettings,
  saveGlobalAlertSettings,
} from '../services/alerts'
import type { AlertSettingsPayload, AlertSettingsResponse, GlobalAlertSettings, NotificationChannel } from '../types'
import styles from '../pages/Alerts.module.css'

const CHANNEL_LABELS: { key: NotificationChannel; label: string; hint: string }[] = [
  { key: 'WHATSAPP', label: 'WhatsApp Business Cloud', hint: 'Canal principal, via un modèle préapprouvé.' },
  { key: 'SMS', label: 'SMS', hint: 'Canal de secours si WhatsApp n’est pas livré en 2 minutes.' },
  { key: 'EMAIL', label: 'E-mail', hint: 'Alertes majeures/critiques et récapitulatif quotidien.' },
  { key: 'DASHBOARD', label: 'Dashboard', hint: 'Toujours activé : les alertes restent visibles dans SECURITEC.' },
]

const asNumber = (value: string, fallback: number) => {
  const number = Number(value)
  return Number.isFinite(number) ? number : fallback
}

interface AlertSettingsPanelProps {
  siteId: string
  isAdmin: boolean
  canConfigure: boolean
  onSettingsSaved: () => void
}

/** Paramétrage des alertes : règles et seuils du site, destinataires, canaux et réglages globaux réservés à l'administrateur. */
export function AlertSettingsPanel({ siteId, isAdmin, canConfigure, onSettingsSaved }: AlertSettingsPanelProps) {
  const [loaded, setLoaded] = useState<AlertSettingsResponse | null>(null)
  const [globalSettings, setGlobalSettings] = useState<GlobalAlertSettings | null>(null)
  const [form, setForm] = useState<AlertSettingsPayload | null>(null)
  const [roundTimesText, setRoundTimesText] = useState('')
  const [dailyEmailRecipientsText, setDailyEmailRecipientsText] = useState('')
  const [saving, setSaving] = useState(false)
  const [savingGlobal, setSavingGlobal] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let cancelled = false
    const run = async () => {
      setLoaded(null)
      setError('')
      setNotice('')
      try {
        const response = await fetchAlertSettings(siteId)
        if (cancelled) return
        setLoaded(response)
        setForm(response.settings)
        setRoundTimesText(response.settings.roundTimes.join(', '))
        setDailyEmailRecipientsText(response.settings.dailyEmailRecipients.join(', '))
      } catch (failure) {
        if (!cancelled) setError(failure instanceof Error ? failure.message : 'Chargement des paramètres impossible.')
      }
    }
    void run()
    if (isAdmin) {
      fetchGlobalAlertSettings()
        .then((response) => {
          if (!cancelled) setGlobalSettings(response.settings)
        })
        .catch(() => {})
    }
    return () => {
      cancelled = true
    }
  }, [siteId, isAdmin])

  const patch = (changes: Partial<AlertSettingsPayload>) => setForm((current) => (current ? { ...current, ...changes } : current))
  const patchThreshold = (key: keyof AlertSettingsPayload['thresholds'], value: number | string[]) =>
    setForm((current) => (current ? { ...current, thresholds: { ...current.thresholds, [key]: value } } : current))
  const toggleChannel = (channel: NotificationChannel) =>
    setForm((current) => (current ? { ...current, channels: { ...current.channels, [channel]: !current.channels[channel] } } : current))
  const toggleRule = (key: string) =>
    setForm((current) => (current ? { ...current, rulesEnabled: { ...current.rulesEnabled, [key]: !current.rulesEnabled[key] } } : current))
  const toggleRecipient = (field: 'supervisorIds' | 'securityManagerIds', id: string) =>
    setForm((current) =>
      current
        ? { ...current, [field]: current[field].includes(id) ? current[field].filter((entry) => entry !== id) : [...current[field], id] }
        : current,
    )
  const patchGlobal = (changes: Partial<GlobalAlertSettings>) => setGlobalSettings((current) => (current ? { ...current, ...changes } : current))

  const save = async () => {
    if (!form) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await saveAlertSettings(siteId, {
        simulationMode: form.simulationMode,
        rulesEnabled: form.rulesEnabled,
        thresholds: form.thresholds,
        channels: form.channels,
        supervisorIds: form.supervisorIds,
        securityManagerIds: form.securityManagerIds,
        roundTimes: roundTimesText.split(',').map((time) => time.trim()).filter((time) => /^\d{2}:\d{2}$/.test(time)),
        dailyEmailEnabled: form.inheritedDailyEmailEnabled ? 'inherit' : form.dailyEmailEnabled,
        dailyEmailHour: form.inheritedDailyEmailHour ? 'inherit' : form.dailyEmailHour,
        dailyEmailRecipients: dailyEmailRecipientsText.split(/[;,\n]/).map((address) => address.trim()).filter(Boolean),
      })
      setNotice('Paramètres du site enregistrés. Ils s’appliquent au prochain scan (toutes les 5 minutes).')
      onSettingsSaved()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Enregistrement impossible.')
    } finally {
      setSaving(false)
    }
  }

  const saveGlobal = async () => {
    if (!globalSettings) return
    setSavingGlobal(true)
    setError('')
    setNotice('')
    try {
      await saveGlobalAlertSettings({
        simulationMode: globalSettings.simulationMode,
        rulesEnabled: globalSettings.rulesEnabled,
        thresholds: globalSettings.thresholds,
        channels: globalSettings.channels,
        dailyEmailEnabled: globalSettings.dailyEmailEnabled,
        dailyEmailHour: globalSettings.dailyEmailHour,
        nightStartHour: globalSettings.nightStartHour,
        nightEndHour: globalSettings.nightEndHour,
        whatsappFallbackMinutes: globalSettings.whatsappFallbackMinutes,
        antiSpamMinutes: globalSettings.antiSpamMinutes,
        escalationMinutes: globalSettings.escalationMinutes,
      })
      setNotice('Réglages globaux enregistrés.')
      onSettingsSaved()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Enregistrement impossible.')
    } finally {
      setSavingGlobal(false)
    }
  }

  if (!loaded || !form) return error ? <p className={styles.inlineError}>{error}</p> : <p className={styles.empty}>Chargement des paramètres d’alerte...</p>

  return (
    <div className={styles.settingsPanel}>
      {error && <p className={styles.inlineError}>{error}</p>}
      {notice && <p className={styles.notice}>{notice}</p>}

      <section className={styles.settingsSection}>
        <div className={styles.settingsHead}>
          <div>
            <h3>Mode simulation</h3>
            <p>Les règles détectent normalement et alimentent le dashboard, mais aucun WhatsApp, SMS ou e-mail n’est envoyé.</p>
          </div>
          <Switch label="Mode simulation" state={form.simulationMode ? 'on' : 'off'} onChange={() => patch({ simulationMode: !form.simulationMode })} disabled={!canConfigure} />
        </div>
      </section>

      <section className={styles.settingsSection}>
        <div className={styles.settingsHead}>
          <div>
            <h3>Récapitulatif quotidien de ce site</h3>
            <p>Les adresses et l’horaire sont indépendants pour chaque site. Les adresses doivent être séparées par une virgule, un point-virgule ou un retour à la ligne.</p>
          </div>
        </div>
        <div className={styles.inlineFields}>
          <Checkbox
            label="Utiliser l’activation globale"
            checked={form.inheritedDailyEmailEnabled}
            disabled={!canConfigure}
            onChange={() => patch({ inheritedDailyEmailEnabled: !form.inheritedDailyEmailEnabled })}
          />
          <Switch
            label="Envoyer le récapitulatif pour ce site"
            state={form.dailyEmailEnabled ? 'on' : 'off'}
            onChange={() => patch({ dailyEmailEnabled: !form.dailyEmailEnabled })}
            disabled={!canConfigure || form.inheritedDailyEmailEnabled}
          />
          <Checkbox
            label="Utiliser l’heure globale"
            checked={form.inheritedDailyEmailHour}
            disabled={!canConfigure}
            onChange={() => patch({ inheritedDailyEmailHour: !form.inheritedDailyEmailHour })}
          />
          <TextField
            label="Heure d’envoi (heure de Madagascar)"
            type="number"
            min={0}
            max={23}
            value={form.dailyEmailHour}
            disabled={!canConfigure || form.inheritedDailyEmailHour}
            onChange={(event) => patch({ dailyEmailHour: asNumber(event.target.value, 7) })}
          />
        </div>
        <TextArea
          label="Adresses e-mail destinataires"
          value={dailyEmailRecipientsText}
          disabled={!canConfigure}
          onChange={(event) => setDailyEmailRecipientsText(event.target.value)}
          placeholder="exemple@star.mg, securite@socolait.mg"
        />
        <p className={styles.muted}>Aucune adresse configurée signifie qu’aucun e-mail ne sera envoyé pour ce site. L’expéditeur SMTP reste celui configuré pour l’application.</p>
      </section>

      <section className={styles.settingsSection}>
        <div className={styles.settingsHead}>
          <div>
            <h3>Règles et seuils</h3>
            <p>Chaque règle peut être désactivée. Les délais sont exprimés en minutes.</p>
          </div>
        </div>
        <div className={styles.ruleSettings}>
          {loaded.rules.map((rule) => {
            const enabled = form.rulesEnabled[rule.key] !== false
            return (
              <div key={rule.key} className={`${styles.ruleSetting} ${!enabled ? styles.ruleDisabled : ''}`}>
                <div className={styles.ruleSettingHead}>
                  <Switch label={rule.label} state={enabled ? 'on' : 'off'} onChange={() => toggleRule(rule.key)} disabled={!canConfigure} />
                  <div>
                    <strong>{rule.label}</strong>
                    <p>{rule.description}</p>
                  </div>
                  <span className={`${styles.ruleSeverity} ${styles[`sevText_${rule.severity}`]}`}>{rule.severity}</span>
                </div>
                {rule.delayKey && (
                  <label className={styles.inlineField}>
                    Délai de déclenchement
                    <input
                      type="number"
                      min={1}
                      value={Number(form.thresholds[rule.delayKey as keyof AlertSettingsPayload['thresholds']]) || rule.delayDefault}
                      disabled={!canConfigure}
                      onChange={(event) => patchThreshold(rule.delayKey as keyof AlertSettingsPayload['thresholds'], asNumber(event.target.value, rule.delayDefault))}
                    />
                    min
                  </label>
                )}
                {rule.key === 'REJETS_IMPORT' && (
                  <div className={styles.inlineFields}>
                    <label className={styles.inlineField}>
                      Seuil de rejets
                      <input
                        type="number"
                        min={1}
                        value={form.thresholds.rejetsSeuil}
                        disabled={!canConfigure}
                        onChange={(event) => patchThreshold('rejetsSeuil', asNumber(event.target.value, 5))}
                      />
                    </label>
                    <label className={styles.inlineField}>
                      Période (heures)
                      <input
                        type="number"
                        min={1}
                        value={form.thresholds.rejetsPeriodeHeures}
                        disabled={!canConfigure}
                        onChange={(event) => patchThreshold('rejetsPeriodeHeures', asNumber(event.target.value, 24))}
                      />
                    </label>
                  </div>
                )}
                {rule.key === 'MOTS_CLES_SENSIBLES' && (
                  <TextField
                    label="Mots-clés (séparés par des virgules)"
                    value={form.thresholds.motsCles.join(', ')}
                    disabled={!canConfigure}
                    onChange={(event) => patchThreshold('motsCles', event.target.value.split(',').map((word) => word.trim()).filter(Boolean))}
                  />
                )}
              </div>
            )
          })}
        </div>
        <TextField
          label="Heures de ronde attendues (HH:MM, séparées par des virgules)"
          value={roundTimesText}
          disabled={!canConfigure}
          onChange={(event) => setRoundTimesText(event.target.value)}
        />
      </section>

      <section className={styles.settingsSection}>
        <div className={styles.settingsHead}>
          <div>
            <h3>Canaux de notification</h3>
            <p>La nuit, les alertes critiques partent uniquement par SMS. Le WhatsApp non livré bascule vers le SMS après 2 minutes.</p>
          </div>
        </div>
        <div className={styles.channelGrid}>
          {CHANNEL_LABELS.map((channel) => (
            <div key={channel.key} className={styles.channelCard}>
              <Switch
                label={channel.label}
                state={form.channels[channel.key] ? 'on' : 'off'}
                onChange={() => toggleChannel(channel.key)}
                disabled={!canConfigure || channel.key === 'DASHBOARD'}
              />
              <div>
                <strong>{channel.label}</strong>
                <p>{channel.hint}</p>
                {loaded.configured[channel.key.toLowerCase() as 'whatsapp' | 'sms' | 'email'] === false && channel.key !== 'DASHBOARD' && (
                  <em>Fournisseur non configuré sur ce serveur.</em>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className={styles.settingsSection}>
        <div className={styles.settingsHead}>
          <div>
            <h3>Destinataires</h3>
            <p>Superviseurs (chefs de poste) et responsables SECURITEC. Sans sélection, tous les comptes du profil correspondant sont prévenus.</p>
          </div>
        </div>
        <div className={styles.recipientGrid}>
          <div>
            <h4>Superviseurs</h4>
            {loaded.users.filter((user) => user.profile === 2 || user.profile === 3).map((user) => (
              <Checkbox
                key={`sup-${user.id}`}
                label={`${user.name} (${user.profile === 2 ? 'chef de poste' : 'responsable'})`}
                checked={form.supervisorIds.includes(user.id)}
                disabled={!canConfigure}
                onChange={() => toggleRecipient('supervisorIds', user.id)}
              />
            ))}
          </div>
          <div>
            <h4>Responsables SECURITEC</h4>
            {loaded.users.filter((user) => user.profile === 1 || user.profile === 3).map((user) => (
              <Checkbox
                key={`sec-${user.id}`}
                label={`${user.name} (${user.profile === 1 ? 'administrateur' : 'responsable sécurité'})`}
                checked={form.securityManagerIds.includes(user.id)}
                disabled={!canConfigure}
                onChange={() => toggleRecipient('securityManagerIds', user.id)}
              />
            ))}
            <p className={styles.muted}>Les rejets d’import sont adressés à l’équipe de développement ARIA (ALERT_DEV_EMAIL).</p>
          </div>
        </div>
      </section>

      {canConfigure && (
        <div className={styles.saveBar}>
          <button type="button" className={styles.primaryButton} onClick={save} disabled={saving}>
            {saving ? 'Enregistrement...' : 'Enregistrer les paramètres du site'}
          </button>
        </div>
      )}

      {isAdmin && globalSettings && (
        <section className={`${styles.settingsSection} ${styles.globalSection}`}>
          <div className={styles.settingsHead}>
            <div>
              <h3>Réglages globaux</h3>
              <p>Valeurs par défaut pour les sites qui n’ont pas défini leur propre activation ou heure de récapitulatif.</p>
            </div>
            <Switch
              label="Mode simulation global"
              state={globalSettings.simulationMode ? 'on' : 'off'}
              onChange={() => patchGlobal({ simulationMode: !globalSettings.simulationMode })}
            />
          </div>
          <div className={styles.numberGrid}>
            <TextField label="Anti-spam (minutes)" type="number" value={globalSettings.antiSpamMinutes} onChange={(event) => patchGlobal({ antiSpamMinutes: asNumber(event.target.value, 30) })} />
            <TextField label="Escalade critique (minutes)" type="number" value={globalSettings.escalationMinutes} onChange={(event) => patchGlobal({ escalationMinutes: asNumber(event.target.value, 15) })} />
            <TextField label="Bascule WhatsApp → SMS (minutes)" type="number" value={globalSettings.whatsappFallbackMinutes} onChange={(event) => patchGlobal({ whatsappFallbackMinutes: asNumber(event.target.value, 2) })} />
            <TextField label="Début de nuit (heure)" type="number" min={0} max={23} value={globalSettings.nightStartHour} onChange={(event) => patchGlobal({ nightStartHour: asNumber(event.target.value, 22) })} />
            <TextField label="Fin de nuit (heure)" type="number" min={0} max={23} value={globalSettings.nightEndHour} onChange={(event) => patchGlobal({ nightEndHour: asNumber(event.target.value, 6) })} />
            <TextField label="Heure du récapitulatif quotidien" type="number" min={0} max={23} value={globalSettings.dailyEmailHour} onChange={(event) => patchGlobal({ dailyEmailHour: asNumber(event.target.value, 7) })} />
          </div>
          <div className={styles.settingsHead}>
            <div><h4>Récapitulatif quotidien par e-mail</h4></div>
            <Switch label="Récapitulatif quotidien" state={globalSettings.dailyEmailEnabled ? 'on' : 'off'} onChange={() => patchGlobal({ dailyEmailEnabled: !globalSettings.dailyEmailEnabled })} />
          </div>
          <div className={styles.saveBar}>
            <button type="button" className={styles.primaryButton} onClick={saveGlobal} disabled={savingGlobal}>
              {savingGlobal ? 'Enregistrement...' : 'Enregistrer les réglages globaux'}
            </button>
          </div>
        </section>
      )}

      {!canConfigure && (
        <TextArea label="Lecture seule" value="Vous pouvez consulter les paramètres, mais seul un compte autorisé à configurer les alertes peut les modifier." disabled readOnly />
      )}
    </div>
  )
}
