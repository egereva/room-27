import { texts } from '../data/texts'

export const demoDocument = `<!doctype html>
<html lang="ru">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${texts.ui.demoDocument}</title>
<style>
  body { margin: 0; padding: 8vh 6vw; background: #17121e; color: #ffecd2; font-family: system-ui, sans-serif; }
  main { max-width: 720px; margin: auto; padding: 8%; border: 1px solid #e8ad6b; }
  p { line-height: 1.6; } strong { color: #ffc078; letter-spacing: .16em; }
  @media print { body { background: white; color: black; } strong { color: black; } }
</style>
<main>
  <strong>${texts.ui.demoDocument}</strong>
  <h1>${texts.finale.title}</h1>
  <p>${texts.ui.demoFileWarning}</p>
  <p>${texts.ui.demoCelebration}</p>
</main>
</html>`
