let audioContext: AudioContext | undefined

async function getAudioContext() {
  if (!audioContext) audioContext = new AudioContext()
  if (audioContext.state === 'suspended') await audioContext.resume()
  return audioContext
}

/** Déverrouille l'audio lors d'une interaction utilisateur (exigence des navigateurs). */
export async function unlockNotificationSound() {
  try {
    await getAudioContext()
  } catch {
    // Certains navigateurs bloquent l'audio tant qu'aucune interaction n'a eu lieu.
  }
}

/** Son bref de cloche pour une nouvelle notification. */
export async function playNotificationSound() {
  try {
    const context = await getAudioContext()
    const now = context.currentTime

    const notes = [880, 1320]
    for (const [index, frequency] of notes.entries()) {
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      const start = now + index * 0.09

      oscillator.type = 'sine'
      oscillator.frequency.setValueAtTime(frequency, start)
      oscillator.frequency.exponentialRampToValueAtTime(frequency * 0.72, start + 0.42)
      gain.gain.setValueAtTime(0.0001, start)
      gain.gain.exponentialRampToValueAtTime(0.11, start + 0.018)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.42)

      oscillator.connect(gain)
      gain.connect(context.destination)
      oscillator.start(start)
      oscillator.stop(start + 0.44)
    }
  } catch {
    // Le badge et le SSE restent fonctionnels si l'audio est interdit.
  }
}
