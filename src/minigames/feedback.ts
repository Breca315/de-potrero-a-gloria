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

export const motionReduced = () => settings().reduced || window.matchMedia('(prefers-reduced-motion: reduce)').matches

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
  kick: [115], contact: [125, 95], wood: [490, 218], tap: [220], card: [158, 285], goal: [330, 440, 554, 660], miss: [294, 185], reward: [392, 494, 587, 784],
}

export function cue(kind: keyof typeof tones | 'crowd') {
  const preferences = settings()
  if (preferences.vibration && (kind === 'goal' || kind === 'miss' || kind === 'reward')) {
    navigator.vibrate?.(kind === 'miss' ? 25 : [32, 24, 50])
  }
  if (!preferences.volume || !window.AudioContext) return
  try {
    audio ??= new AudioContext()
    void audio.resume().catch(() => {})
    const now = audio.currentTime
    if (kind === 'crowd') {
      const buffer = audio.createBuffer(1, Math.ceil(audio.sampleRate * .48), audio.sampleRate)
      const samples = buffer.getChannelData(0)
      for (let index = 0; index < samples.length; index++) samples[index] = (Math.random() * 2 - 1)
      const voice = audio.createBufferSource()
      voice.buffer = buffer
      const filter = audio.createBiquadFilter()
      filter.type = 'bandpass'
      filter.frequency.value = 440
      const gain = audio.createGain()
      gain.gain.setValueAtTime(.0001, now)
      gain.gain.linearRampToValueAtTime(preferences.volume * .0007, now + .08)
      gain.gain.exponentialRampToValueAtTime(.0001, now + .47)
      voice.connect(filter).connect(gain).connect(audio.destination)
      voice.start(now)
      return
    }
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
