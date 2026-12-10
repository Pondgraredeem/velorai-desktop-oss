// The shell reuses this surface for other dialogs. Always undo the decoration.
function renderVeloraiAbout(state) {
  const dialog = document.getElementById('dialog')
  const about = state.message === 'Velorai Desktop' &&
    ['О программе', 'About Velorai Desktop'].includes(state.title) &&
    state.buttons.length === 2
  dialog.classList.toggle('vlr-about', about)
  dialog.querySelector('.vlr-sunset')?.remove()
  if (!about) return
  const canvas = document.createElement('canvas')
  canvas.className = 'vlr-sunset'
  canvas.setAttribute('aria-hidden', 'true')
  landscape(canvas)
  dialog.prepend(canvas)
}
