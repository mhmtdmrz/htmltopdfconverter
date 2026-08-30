import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { wrapHtmlForPreview } from './utils/htmlToPdf'

const MIN_WIDTH = 800

interface HtmlPreviewProps {
  html: string
}

export function HtmlPreview({ html }: HtmlPreviewProps) {
  const stageRef = useRef<HTMLDivElement>(null)
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const [scale, setScale] = useState(1)
  const [frameSize, setFrameSize] = useState({ width: MIN_WIDTH, height: 1123 })
  const srcDoc = useMemo(() => wrapHtmlForPreview(html), [html])

  const updateScale = useCallback(() => {
    const stage = stageRef.current
    if (!stage) {
      return
    }
    const available = Math.max(stage.clientWidth - 32, 120)
    setScale(Math.min(1, available / frameSize.width))
  }, [frameSize.width])

  useEffect(() => {
    const iframe = iframeRef.current
    if (!iframe) {
      return
    }

    let cancelled = false
    let measureTimer = 0

    const measure = () => {
      const doc = iframe.contentDocument
      if (!doc?.body || cancelled) {
        return
      }

      const width = Math.max(
        MIN_WIDTH,
        doc.documentElement.scrollWidth,
        doc.body.scrollWidth,
      )
      const height = Math.max(
        doc.documentElement.scrollHeight,
        doc.body.scrollHeight,
        400,
      )

      setFrameSize({ width, height })
    }

    const handleLoad = () => {
      measure()
      window.clearTimeout(measureTimer)
      measureTimer = window.setTimeout(measure, 400)
    }

    iframe.addEventListener('load', handleLoad)
    if (iframe.contentDocument?.readyState === 'complete') {
      handleLoad()
    }
    return () => {
      cancelled = true
      window.clearTimeout(measureTimer)
      iframe.removeEventListener('load', handleLoad)
    }
  }, [srcDoc])

  useEffect(() => {
    updateScale()
    const stage = stageRef.current
    if (!stage || typeof ResizeObserver === 'undefined') {
      return
    }
    const observer = new ResizeObserver(() => updateScale())
    observer.observe(stage)
    return () => observer.disconnect()
  }, [updateScale])

  return (
    <div className="preview-stage" ref={stageRef}>
      <div
        className="preview-scaler"
        style={{
          width: frameSize.width * scale,
          height: frameSize.height * scale,
        }}
      >
        <iframe
          ref={iframeRef}
          title="HTML önizleme"
          className="preview-frame"
          sandbox="allow-same-origin allow-scripts"
          srcDoc={srcDoc}
          style={{
            width: frameSize.width,
            height: frameSize.height,
            transform: `scale(${scale})`,
            transformOrigin: 'top left',
          }}
        />
      </div>
    </div>
  )
}
