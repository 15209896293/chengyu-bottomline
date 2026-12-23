import test from 'node:test'
import assert from 'node:assert/strict'
import { createStepPlayback } from '../src/engine/stepPlayback.js'

function setup() {
  let index = 2
  let playing = false
  let tick = null
  const playback = createStepPlayback({
    count: 6,
    getIndex: () => index,
    setIndex: value => { index = value },
    onPlayingChange: value => { playing = value },
    schedule: callback => { tick = callback; return 1 },
    cancel: () => { tick = null },
  })
  return { playback, tick: () => tick?.(), index: () => index, playing: () => playing }
}

test('plays every preset once and stops at the last preset', () => {
  const state = setup()
  state.playback.play()
  assert.equal(state.index(), 0)
  for (let i = 1; i <= 5; i++) {
    state.tick()
    assert.equal(state.index(), i)
  }
  assert.equal(state.playing(), false)
  state.tick()
  assert.equal(state.index(), 5)
})

test('pause resumes from the current preset and reset starts a new run', () => {
  const state = setup()
  state.playback.play()
  state.tick()
  state.playback.stop(true)
  state.tick()
  assert.equal(state.index(), 1)
  state.playback.play()
  state.tick()
  assert.equal(state.index(), 2)
  state.playback.stop()
  state.playback.play()
  assert.equal(state.index(), 0)
})
