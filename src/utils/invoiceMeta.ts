function cleanText(value: string | null | undefined): string {
  return (value ?? '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function sanitizeFileName(value: string): string {
  return value
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/g, '')
}

function cellText(el: Element | null | undefined): string {
  return cleanText(el?.textContent)
}

function isInvoiceDocument(html: string, doc: Document): boolean {
  const blob = `${html}\n${doc.body.textContent ?? ''}`
  return /fatura\s*no/i.test(blob) ||
    /e-?\s*ar[sş]iv\s*fatura/i.test(blob) ||
    /e-?\s*fatura/i.test(blob) ||
    /EARSIVFATURA|TEMELFATURA|TICARIFATURA/i.test(blob)
}

function extractInvoiceNumber(html: string, doc: Document): string | null {
  for (const el of doc.querySelectorAll('td, th, span, div, label')) {
    const text = cellText(el)
    if (!/^fatura\s*no\s*:?$/i.test(text) && !/^fatura\s*no\s*:/i.test(text)) {
      continue
    }

    const sameCell = text.match(/^fatura\s*no\s*:?\s*([A-Z0-9][A-Z0-9/_-]{5,})$/i)
    if (sameCell?.[1]) {
      return sameCell[1]
    }

    const next = el.nextElementSibling
    const nextText = cellText(next)
    if (nextText) {
      return nextText
    }

    const row = el.closest('tr')
    const cells = row ? Array.from(row.querySelectorAll('td, th')) : []
    const index = cells.findIndex((cell) => cell === el || cell.contains(el))
    if (index >= 0 && cells[index + 1]) {
      const siblingText = cellText(cells[index + 1])
      if (siblingText) {
        return siblingText
      }
    }
  }

  const jsonMatch = html.match(/"no"\s*:\s*"([^"]+)"/i)
  if (jsonMatch?.[1]) {
    return cleanText(jsonMatch[1])
  }

  const textMatch = (doc.body.textContent ?? '').match(
    /Fatura\s*No\s*:?\s*([A-Z]{2,}\d{8,})/i,
  )
  return textMatch?.[1] ? cleanText(textMatch[1]) : null
}

function isSayinLabel(text: string): boolean {
  return /^say[iı]n$/i.test(text)
}

function nameAfterSayinPrefix(text: string): string | null {
  const match = text.match(/^say[iı]n\s+(.+)$/i)
  const name = cleanText(match?.[1])
  return isPlausiblePersonName(name) ? name : null
}

function isPlausiblePersonName(text: string): boolean {
  if (text.length < 2 || text.length > 80) {
    return false
  }
  if (
    /tckn|vk[nıi]|vergi|tel\s*:|fax\s*:|e-?posta|web sitesi|mahalle|mah\.|cadde|cad\.|sokak|no\s*:|kapı no|türkiye/i.test(
      text,
    )
  ) {
    return false
  }
  return true
}

function extractCustomerName(html: string, doc: Document): string | null {
  const scopes: ParentNode[] = []
  const customerTable = doc.querySelector('#customerPartyTable')
  if (customerTable) {
    scopes.push(customerTable)
  }
  scopes.push(doc.body)

  for (const scope of scopes) {
    const rows = Array.from(scope.querySelectorAll('tr'))
    for (let index = 0; index < rows.length; index += 1) {
      const rowText = cellText(rows[index])
      if (!isSayinLabel(rowText)) {
        continue
      }
      const nextName = cellText(rows[index + 1]?.querySelector('td, th') ?? rows[index + 1])
      if (isPlausiblePersonName(nextName)) {
        return nextName
      }
    }

    for (const el of scope.querySelectorAll('td, th, span, div, p, strong, b')) {
      const text = cellText(el)
      if (!text) {
        continue
      }

      const prefixed = nameAfterSayinPrefix(text)
      if (prefixed) {
        return prefixed
      }

      if (!isSayinLabel(text)) {
        continue
      }

      const row = el.closest('tr')
      const nextRow = row?.nextElementSibling
      const nextCell = nextRow?.querySelector('td, th')
      const name = cellText(nextCell)
      if (isPlausiblePersonName(name)) {
        return name
      }
    }
  }

  const htmlMatch = html.match(
    /SAY[Iİ]N<\/span>\s*<\/td>\s*<\/tr>\s*<tr[^>]*>\s*<td[^>]*>([\s\S]*?)<\/td>/i,
  )
  if (htmlMatch?.[1]) {
    const decoded = cleanText(
      htmlMatch[1]
        .replace(/<[^>]+>/g, ' ')
        .replace(/&nbsp;/gi, ' ')
        .replace(/&amp;/gi, '&'),
    )
    if (isPlausiblePersonName(decoded)) {
      return decoded
    }
  }

  return null
}

export function suggestPdfFileName(html: string, uploadedFileName?: string): string {
  const fromUpload = uploadedFileName
    ? sanitizeFileName(uploadedFileName.replace(/\.html?$/i, ''))
    : ''

  const doc = new DOMParser().parseFromString(html, 'text/html')
  if (isInvoiceDocument(html, doc)) {
    const customerName = extractCustomerName(html, doc)
    const invoiceNo = extractInvoiceNumber(html, doc)

    if (customerName && invoiceNo) {
      return sanitizeFileName(`${customerName} - ${invoiceNo}`)
    }
    if (customerName) {
      return sanitizeFileName(customerName)
    }
    if (invoiceNo) {
      return sanitizeFileName(invoiceNo)
    }
  }

  if (fromUpload) {
    return fromUpload
  }

  const title = cleanText(doc.querySelector('title')?.textContent)
  return sanitizeFileName(title || 'belge')
}

export function uniquePdfFileName(desired: string, existing: string[]): string {
  const base = sanitizeFileName(desired.replace(/\.pdf$/i, '')) || 'belge'
  const used = new Set(existing.map((name) => name.toLowerCase()))
  let candidate = base
  let suffix = 2
  while (used.has(candidate.toLowerCase())) {
    candidate = `${base} (${suffix})`
    suffix += 1
  }
  return candidate
}
