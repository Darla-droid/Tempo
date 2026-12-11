import React, { useEffect, useRef, useState } from 'react'
import { BookOpen, Play, Square } from 'lucide-react'

const songs = [
  {
    title: 'Ode to Joy', credit: 'Ludwig van Beethoven', tempo: 88,
    chords: ['C', 'G', 'C', 'G'],
    bars: ['E4 E4 F4 G4', 'G4 F4 E4 D4', 'C4 C4 D4 E4', 'E4:1.5 D4:0.5 D4:2'],
  },
  {
    title: 'Mary Had a Little Lamb', credit: 'Traditional', tempo: 92,
    chords: ['C', 'C', 'G', 'C', 'C', 'C', 'G', 'C'],
    bars: ['E4 D4 C4 D4', 'E4 E4 E4:2', 'D4 D4 D4:2', 'E4 G4 G4:2',
      'E4 D4 C4 D4', 'E4 E4 E4 E4', 'D4 D4 E4 D4', 'C4:4'],
  },
  {
    title: 'Frère Jacques', credit: 'Traditional', tempo: 100, days: 3,
    chords: ['C', 'C', 'C', 'C', 'F', 'F', 'C', 'C'],
    bars: ['C4 D4 E4 C4', 'C4 D4 E4 C4', 'E4 F4 G4:2', 'E4 F4 G4:2',
      'G4:0.5 A4:0.5 G4:0.5 F4:0.5 E4 C4', 'G4:0.5 A4:0.5 G4:0.5 F4:0.5 E4 C4',
      'C4 G3 C4:2', 'C4 G3 C4:2'],
    challenge: 'Count “1 and 2 and” through the four eighth notes. Guitar and ukulele can alternate down and up strums in those bars.',
  },
  {
    title: 'Evening Etude', credit: 'Tempo original', tempo: 112, days: 7,
    chords: ['C', 'Am', 'F', 'G', 'C', 'Am', 'F', 'G', 'C'],
    bars: ['E4:0.5 G4:0.5 A4 G4:0.5 E4:0.5 C4', 'A4:1.5 E4:0.5 C4 E4',
      'F4:0.5 A4:0.5 C5:1.5 A4:0.5 F4', 'D4:0.5 G4:0.5 B4:1.5 A4:0.5 G4',
      'E4:0.5 G4:0.5 C5 G4:0.5 E4:0.5 C4', 'E4 A4:0.5 C5:0.5 B4 A4',
      'A4:0.5 G4:0.5 F4:1.5 E4:0.5 F4', 'G4 B4:0.5 A4:0.5 G4 D4', 'C4:4'],
    challenge: 'Keep the beat steady through the dotted rhythms and wider leaps. On drums, keep the kick and snare pattern and play eighth notes on the hi-hat.',
  },
]

export const songUnlocks = songs.filter(song => song.days)

const guides = {
  Guitar: ['Chord shapes (low E to high E)', { C: 'x32010', G: '320003', F: 'xx3211', Am: 'x02210' }, 'Start with one down strum per beat. An x means mute that string.'],
  Piano: ['Left-hand chords', { C: 'C–E–G', G: 'G–B–D', F: 'F–A–C', Am: 'A–C–E' }, 'Play the melody with your right hand. Play each new chord on beat 1 with your left.'],
  Ukulele: ['Chord shapes (G–C–E–A)', { C: '0003', G: '0232', F: '2010', Am: '2000' }, 'Start with one down strum per beat. A 0 means play the string open.'],
  Bass: ['Root notes', { C: 'A string, fret 3', G: 'E string, fret 3', F: 'E string, fret 1', Am: 'open A string' }, 'Play the root of each bar on all four beats.'],
  Drums: ['4/4 accompaniment', 'Kick: 1 and 3 · Snare: 2 and 4 · Closed hi-hat: all four beats', 'Keep this groove in every bar and play along with the melody.'],
  Violin: ['Fingerings in first position', 'G3, D4, A4: open strings · C4: G string, 3 · E4, F4, G4: D string, 1 / low 2 / 3 · B4, C5: A string, 1 / low 2', 'Start with a separate bow stroke for every note.'],
  Flute: ['Melody practice', 'Follow the notes in each bar.', 'Use a gentle tongue attack on repeated notes and sustain the longer notes.'],
  Voice: ['Melody practice', 'C = do · D = re · E = mi · F = fa · G = sol · A = la · B = ti', 'Sing on “la” or use solfège. Choose a comfortable octave.'],
}

function frequency(note) {
  const semitones = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
  const midi = (Number(note[1]) + 1) * 12 + semitones[note[0]]
  return 440 * 2 ** ((midi - 69) / 12)
}

export default function SongLibrary({ instrument, practiceDays }) {
  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [error, setError] = useState('')
  const audio = useRef(null)
  const song = songs[index]
  const [heading, shapes, tip] = guides[instrument]
  const fingering = typeof shapes === 'string' ? shapes : [...new Set(song.chords)]
    .map(chord => `${chord}: ${shapes[chord]}`).join(' · ')
  const difficulty = song.days === 7 ? 'Advanced' : song.days === 3 ? 'Intermediate' : 'Beginner'
  const fluteOctave = instrument === 'Flute' && song.bars.some(bar => bar.includes('G3'))

  function stop() {
    if (!audio.current) return
    clearTimeout(audio.current.timer)
    void audio.current.context.close().catch(() => {})
    audio.current = null
  }

  useEffect(() => stop, [])

  async function play() {
    if (audio.current) {
      stop()
      setPlaying(false)
      return
    }
    setError('')
    try {
      const context = new AudioContext()
      const playback = { context }
      audio.current = playback
      setPlaying(true)
      await context.resume()
      if (audio.current !== playback) return
      const beat = 60 / song.tempo
      let start = context.currentTime + 0.05
      for (const token of song.bars.join(' ').split(' ')) {
        const [note, count = '1'] = token.split(':')
        const duration = Number(count) * beat
        const tone = context.createOscillator()
        const envelope = context.createGain()
        tone.type = 'triangle'
        tone.frequency.value = frequency(instrument === 'Flute' && note === 'G3' ? 'G4' : note)
        envelope.gain.setValueAtTime(0, start)
        envelope.gain.linearRampToValueAtTime(0.17, start + 0.025)
        envelope.gain.exponentialRampToValueAtTime(0.001, start + duration * 0.9)
        tone.connect(envelope).connect(context.destination)
        tone.start(start)
        tone.stop(start + duration)
        start += duration
      }
      playback.timer = setTimeout(() => {
        stop()
        setPlaying(false)
      }, (start - context.currentTime) * 1000)
    } catch {
      if (!audio.current) return
      stop()
      setPlaying(false)
      setError('The melody preview could not play in this browser.')
    }
  }

  return <section className="card panel song-library" aria-label="Song library">
    <div className="song-heading"><BookOpen size={22}/><div><h2>Songs for {instrument}</h2>
      <p>{practiceDays} {practiceDays === 1 ? 'day' : 'days'} practiced · Unlock more songs at 3 and 7 days</p>
    </div></div>
    <div className="song-picker" aria-label="Choose a song">
      {songs.map((item, position) => <button key={item.title} className="outline" disabled={practiceDays < (item.days ?? 0)} aria-pressed={position === index} onClick={() => {
        stop()
        setPlaying(false)
        setError('')
        setIndex(position)
      }}>{item.title}{practiceDays < (item.days ?? 0) && <small>Locked · {item.days} days</small>}</button>)}
    </div>
    <div className="song-sheet" key={song.title}>
      <div className="section-heading">
        <div><h3>{song.title}</h3><p>{difficulty} · {song.credit} · {song.tempo} BPM</p></div>
        <button className="primary" onClick={play}>{playing ? <><Square size={15}/> Stop preview</> : <><Play size={15}/> Hear melody</>}</button>
      </div>
      {error && <p role="alert">{error}</p>}
      <p><strong>{heading}</strong> · {fingering}</p>
      <p>{tip}</p>
      {fluteOctave && <p>Play G3 an octave higher on flute, as in the preview.</p>}
      {song.challenge && <p>{song.challenge}</p>}
      <div className="song-bars">
        {song.bars.map((bar, position) => <div className="song-bar" key={position}>
          <span>Bar {position + 1}</span>
          {['Guitar', 'Piano', 'Ukulele', 'Bass'].includes(instrument) && <strong>{song.chords[position]}</strong>}
          <div>{bar.split(' ').map((token, noteIndex) => {
            const [note, beats] = token.split(':')
            return <span className="song-note" key={noteIndex}>{note}{beats && <small> ×{beats}</small>}</span>
          })}</div>
        </div>)}
      </div>
      <p className="song-timing">Each note lasts one beat unless marked otherwise. The number in a note, like C4, indicates its octave.</p>
    </div>
  </section>
}
