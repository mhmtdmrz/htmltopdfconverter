import type { Orientation, PaperFormat, PdfSettings } from '../types'

const PAPER_MM: Record<PaperFormat, { width: number; height: number }> = {
  a4: { width: 210, height: 297 },
  a3: { width: 297, height: 420 },
  letter: { width: 216, height: 279 },
  legal: { width: 216, height: 356 },
}

function getPaperSize(format: PaperFormat, orientation: Orientation) {
  const size = PAPER_MM[format]
  return orientation === 'landscape'
    ? { width: size.height, height: size.width }
    : { width: size.width, height: size.height }
}

const CAPTURE_STYLES = `
  html, body {
    background: #ffffff !important;
    overflow: visible !important;
    height: auto !important;
    max-height: none !important;
    min-height: 0 !important;
    width: max-content !important;
    max-width: none !important;
    margin: 0 !important;
    padding: 0 !important;
  }
  body::after {
    content: '';
    display: table;
    clear: both;
  }
`

const PREVIEW_STYLES = `
  html, body {
    background: #ffffff;
    overflow: visible !important;
  }
`

export function wrapHtmlForPreview(html: string): string {
  const trimmed = html.trim()
  const injection = `<style data-html-preview>${PREVIEW_STYLES}</style>`

  if (/<html[\s>]/i.test(trimmed)) {
    if (/<head[\s>]/i.test(trimmed)) {
      return trimmed.replace(/<head([^>]*)>/i, `<head$1>${injection}`)
    }
    return trimmed.replace(
      /<html([^>]*)>/i,
      `<html$1><head>${injection}</head>`,
    )
  }

  return `<!DOCTYPE html>
<html>
  <head>
    <meta charset="UTF-8" />
    ${injection}
    <style>
      body {
        font-family: system-ui, -apple-system, Segoe UI, sans-serif;
        padding: 24px;
        color: #1f1f1f;
        line-height: 1.6;
      }
    </style>
  </head>
  <body>${trimmed}</body>
</html>`
}

export function wrapHtmlDocument(html: string): string {
  const trimmed = html.trim()

  if (/<html[\s>]/i.test(trimmed)) {
    if (/<head[\s>]/i.test(trimmed)) {
      return trimmed.replace(
        /<head([^>]*)>/i,
        `<head$1><style data-html-to-pdf>${CAPTURE_STYLES}</style>`,
      )
    }
    return trimmed.replace(
      /<html([^>]*)>/i,
      `<html$1><head><style data-html-to-pdf>${CAPTURE_STYLES}</style></head>`,
    )
  }

  return `<!DOCTYPE html>
<html>
  <head>
    <meta charset="UTF-8" />
    <style data-html-to-pdf>${CAPTURE_STYLES}
      body {
        font-family: system-ui, -apple-system, Segoe UI, sans-serif;
        padding: 24px;
        color: #1f1f1f;
        line-height: 1.6;
      }
    </style>
  </head>
  <body>${trimmed}</body>
</html>`
}

function waitForImages(doc: Document): Promise<void> {
  const images = Array.from(doc.images)
  if (images.length === 0) {
    return Promise.resolve()
  }

  return Promise.all(
    images.map(
      (img) =>
        img.complete
          ? Promise.resolve()
          : new Promise<void>((resolve) => {
              img.addEventListener('load', () => resolve(), { once: true })
              img.addEventListener('error', () => resolve(), { once: true })
            }),
    ),
  ).then(() => undefined)
}

async function waitForDynamicContent(doc: Document): Promise<void> {
  const qr = doc.getElementById('qrcode')
  const deadline = Date.now() + 2000

  while (Date.now() < deadline) {
    const qrReady = !qr || qr.querySelector('canvas, svg, img, table')
    if (qrReady) {
      break
    }
    await new Promise((resolve) => window.setTimeout(resolve, 50))
  }

  await new Promise((resolve) => window.setTimeout(resolve, 150))
}

function loadIframe(iframe: HTMLIFrameElement, html: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => resolve(), 4000)
    iframe.addEventListener(
      'load',
      () => {
        window.clearTimeout(timer)
        resolve()
      },
      { once: true },
    )
    iframe.addEventListener(
      'error',
      () => {
        window.clearTimeout(timer)
        reject(new Error('HTML belgesi yüklenemedi'))
      },
      { once: true },
    )
    iframe.srcdoc = html
  })
}

function measureContentBox(doc: Document): {
  x: number
  y: number
  width: number
  height: number
} {
  const view = doc.defaultView
  let minLeft = Infinity
  let minTop = Infinity
  let maxRight = 0
  let maxBottom = 0

  for (const node of doc.body.querySelectorAll('*')) {
    const el = node as HTMLElement
    const style = view?.getComputedStyle(el)
    if (!style || style.display === 'none' || style.visibility === 'hidden') {
      continue
    }

    const rect = el.getBoundingClientRect()
    if (rect.width < 1 && rect.height < 1) {
      continue
    }

    minLeft = Math.min(minLeft, rect.left)
    minTop = Math.min(minTop, rect.top)
    maxRight = Math.max(maxRight, rect.right)
    maxBottom = Math.max(maxBottom, rect.bottom)
  }

  if (!Number.isFinite(minLeft) || maxRight <= minLeft || maxBottom <= minTop) {
    return {
      x: 0,
      y: 0,
      width: Math.max(doc.body.scrollWidth, 1),
      height: Math.max(doc.body.scrollHeight, 1),
    }
  }

  return {
    x: Math.max(0, Math.floor(minLeft)),
    y: Math.max(0, Math.floor(minTop)),
    width: Math.max(1, Math.ceil(maxRight - minLeft)),
    height: Math.max(1, Math.ceil(maxBottom - minTop)),
  }
}

function isNearWhite(r: number, g: number, b: number, a: number): boolean {
  if (a < 8) {
    return true
  }
  return r >= 248 && g >= 248 && b >= 248
}

function trimCanvasWhitespace(source: HTMLCanvasElement): HTMLCanvasElement {
  const context = source.getContext('2d', { willReadFrequently: true })
  if (!context) {
    return source
  }

  const { width, height } = source
  const { data } = context.getImageData(0, 0, width, height)

  const hasInk = (offset: number) =>
    !isNearWhite(data[offset], data[offset + 1], data[offset + 2], data[offset + 3])

  let top = 0
  let bottom = height - 1
  let left = 0
  let right = width - 1

  scanTop: for (; top < height; top += 1) {
    for (let x = 0; x < width; x += 1) {
      if (hasInk((top * width + x) * 4)) {
        break scanTop
      }
    }
  }

  scanBottom: for (; bottom >= top; bottom -= 1) {
    for (let x = 0; x < width; x += 1) {
      if (hasInk((bottom * width + x) * 4)) {
        break scanBottom
      }
    }
  }

  scanLeft: for (; left < width; left += 1) {
    for (let y = top; y <= bottom; y += 1) {
      if (hasInk((y * width + left) * 4)) {
        break scanLeft
      }
    }
  }

  scanRight: for (; right >= left; right -= 1) {
    for (let y = top; y <= bottom; y += 1) {
      if (hasInk((y * width + right) * 4)) {
        break scanRight
      }
    }
  }

  const pad = 2
  left = Math.max(0, left - pad)
  top = Math.max(0, top - pad)
  right = Math.min(width - 1, right + pad)
  bottom = Math.min(height - 1, bottom + pad)

  const cropWidth = right - left + 1
  const cropHeight = bottom - top + 1

  if (
    cropWidth <= 1 ||
    cropHeight <= 1 ||
    (left <= pad && top <= pad && right >= width - 1 - pad && bottom >= height - 1 - pad)
  ) {
    return source
  }

  const cropped = document.createElement('canvas')
  cropped.width = cropWidth
  cropped.height = cropHeight
  const croppedContext = cropped.getContext('2d')
  if (!croppedContext) {
    return source
  }

  croppedContext.fillStyle = '#ffffff'
  croppedContext.fillRect(0, 0, cropWidth, cropHeight)
  croppedContext.drawImage(
    source,
    left,
    top,
    cropWidth,
    cropHeight,
    0,
    0,
    cropWidth,
    cropHeight,
  )
  return cropped
}

async function canvasToPdf(
  canvas: HTMLCanvasElement,
  settings: PdfSettings,
  paper: { width: number; height: number },
): Promise<Blob> {
  const { jsPDF } = await import('jspdf')
  const pdf = new jsPDF({
    orientation: settings.orientation,
    unit: 'mm',
    format: settings.format,
    compress: true,
  })

  const margin = Math.max(0, settings.marginMm)
  const usableWidth = Math.max(paper.width - margin * 2, 10)
  const usableHeight = Math.max(paper.height - margin * 2, 10)

  const imgWidthMm = usableWidth
  const imgHeightMm = (canvas.height / canvas.width) * imgWidthMm
  const pageSlicePx = (usableHeight / imgHeightMm) * canvas.height

  let sourceY = 0
  let pageIndex = 0

  while (sourceY < canvas.height - 0.5) {
    const sliceHeight = Math.min(pageSlicePx, canvas.height - sourceY)
    const pageCanvas = document.createElement('canvas')
    pageCanvas.width = canvas.width
    pageCanvas.height = Math.max(1, Math.ceil(sliceHeight))

    const context = pageCanvas.getContext('2d')
    if (!context) {
      throw new Error('Canvas bağlamı oluşturulamadı')
    }

    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, pageCanvas.width, pageCanvas.height)
    context.drawImage(
      canvas,
      0,
      sourceY,
      canvas.width,
      sliceHeight,
      0,
      0,
      canvas.width,
      sliceHeight,
    )

    const pageImage = pageCanvas.toDataURL('image/jpeg', 0.95)
    const sliceHeightMm = (sliceHeight / canvas.width) * imgWidthMm

    if (pageIndex > 0) {
      pdf.addPage()
    }

    pdf.addImage(pageImage, 'JPEG', margin, margin, imgWidthMm, sliceHeightMm)

    sourceY += pageSlicePx
    pageIndex += 1

    if (pageIndex > 120) {
      break
    }
  }

  return pdf.output('blob')
}

export function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1500)
}

export async function convertHtmlToPdf(
  html: string,
  settings: PdfSettings,
): Promise<Blob> {
  const html2canvas = (await import('html2canvas')).default
  const wrapped = wrapHtmlDocument(html)
  const paper = getPaperSize(settings.format, settings.orientation)

  const iframe = document.createElement('iframe')
  iframe.setAttribute('sandbox', 'allow-same-origin allow-scripts')
  iframe.setAttribute('scrolling', 'no')
  iframe.style.cssText = [
    'position:fixed',
    'left:0',
    'top:0',
    'width:1200px',
    'height:50px',
    'border:0',
    'opacity:0.01',
    'pointer-events:none',
    'background:#fff',
    'z-index:-1',
  ].join(';')

  document.body.appendChild(iframe)

  try {
    await loadIframe(iframe, wrapped)
    const doc = iframe.contentDocument
    if (!doc?.body) {
      throw new Error('HTML belgesi yüklenemedi')
    }

    await waitForImages(doc)
    await waitForDynamicContent(doc)

    doc.documentElement.style.height = 'auto'
    doc.body.style.height = 'auto'
    doc.documentElement.style.overflow = 'visible'
    doc.body.style.overflow = 'visible'

    const box = measureContentBox(doc)
    const width = box.x + box.width + 2
    const height = box.y + box.height + 2
    iframe.style.width = `${width}px`
    iframe.style.height = `${height}px`

    await new Promise((resolve) => window.setTimeout(resolve, 80))

    const rawCanvas = await html2canvas(doc.body, {
      scale: settings.scale,
      width,
      height,
      windowWidth: width,
      windowHeight: height,
      x: 0,
      y: 0,
      scrollX: 0,
      scrollY: 0,
      useCORS: true,
      allowTaint: true,
      backgroundColor: '#ffffff',
      logging: false,
      imageTimeout: 15000,
      onclone: (clonedDoc) => {
        clonedDoc.documentElement.style.margin = '0'
        clonedDoc.documentElement.style.padding = '0'
        clonedDoc.documentElement.style.width = `${width}px`
        clonedDoc.documentElement.style.height = `${height}px`
        clonedDoc.documentElement.style.overflow = 'visible'
        clonedDoc.body.style.margin = '0'
        clonedDoc.body.style.padding = '0'
        clonedDoc.body.style.width = `${width}px`
        clonedDoc.body.style.height = `${height}px`
        clonedDoc.body.style.overflow = 'visible'
        clonedDoc.body.style.maxHeight = 'none'
      },
    })

    return await canvasToPdf(trimCanvasWhitespace(rawCanvas), settings, paper)
  } finally {
    iframe.remove()
  }
}

export function extractTitle(html: string): string | null {
  const match = html.match(/<title[^>]*>([^<]+)<\/title>/i)
  return match?.[1]?.trim() || null
}
