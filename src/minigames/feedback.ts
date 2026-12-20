import { useState } from 'react'

const KEY = 'potrero.preferencias'
const defaults = { volume: 35, vibration: false, reduced: false }
export type FeedbackSettings = typeof defaults

function settings(): FeedbackSettings {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    return {
      volume: typeof value?.volume === 'number' ? Math.min(100, Math.max(0, value.volume)) : defaults.volume,
      vibration: value?.vibration === true, reduced: value?.reduced === true,
    }
  } catch { return defaults }
}

export function applyVisualSettings() {
  document.documentElement.classList.toggle('reduced-fx', settings().reduced)
}

export function useFeedbackSettings() {
  const [value, setValue] = useState(settings)
  return [value, (next: FeedbackSettings) => {
    try {
      localStorage.setItem(KEY, JSON.stringify(next))
      setValue(next)
      applyVisualSettings()
    } catch { /* Existing settings still apply if storage is unavailable. */ }
  }] as const
}

let audio: AudioContext | undefined
const tones = {
  tap: [220], card: [158, 285], goal: [330, 440, 554, 660], miss: [294, 185], reward: [392, 494, 587, 784],
}

export function cue(kind: keyof typeof tones) {
  const preferences = settings()
  if (preferences.vibration && (kind === 'goal' || kind === 'miss' || kind === 'reward')) {
    navigator.vibrate?.(kind === 'miss' ? 25 : [32, 24, 50])
  }
  if (!preferences.volume || !window.AudioContext) return
  try {
    audio ??= new AudioContext()
    void audio.resume().catch(() => {})
    const now = audio.currentTime
    for (const [index, hz] of tones[kind].entries()) {
      const at = now + index * .075
      const voice = audio.createOscillator()
      const envelope = audio.createGain()
      voice.type = kind === 'card' ? 'triangle' : 'sine'
      voice.frequency.value = hz
      envelope.gain.setValueAtTime(0.0001, at)
      envelope.gain.exponentialRampToValueAtTime(preferences.volume * .001, at + .012)
      envelope.gain.exponentialRampToValueAtTime(0.0001, at + .14)
      voice.connect(envelope).connect(audio.destination)
      voice.start(at)
      voice.stop(at + .16)
    }
  } catch { /* Audio is optional on browsers that block playback. */ }
}
