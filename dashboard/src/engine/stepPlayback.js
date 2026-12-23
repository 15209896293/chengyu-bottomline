// Play each preset once. Manual selection and reset stop the current run.
export function createStepPlayback({
  count, getIndex, setIndex, onPlayingChange,
  schedule = setInterval, cancel = clearInterval, delay = 1500,
}) {
  let timer = null
  let paused = false

  function stop(resume = false) {
    if (timer !== null) cancel(timer)
    timer = null
    paused = resume
    onPlayingChange(false)
  }

  function play() {
    if (timer !== null || count < 2) return
    if (!paused || getIndex() >= count - 1) setIndex(0)
    paused = false
    onPlayingChange(true)
    timer = schedule(() => {
      const next = Math.min(getIndex() + 1, count - 1)
      setIndex(next)
      if (next === count - 1) stop()
    }, delay)
  }

  return { play, stop }
}
