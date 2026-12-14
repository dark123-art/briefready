const enc = new TextEncoder()

function hex(buf: ArrayBuffer) {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

function b64(buf: ArrayBuffer) {
  return btoa(String.fromCharCode(...new Uint8Array(buf)))
}

function unb64(s: string) {
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
}

export async function sha256(text: string) {
  return hex(await crypto.subtle.digest('SHA-256', enc.encode(text)))
}

export function sealIdFromHash(h: string) {
  const s = h.slice(0, 16).toUpperCase()
  return `BR-${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}`
}

export interface SealRecord {
  id: string
  hash: string
  body: string
  full: string
  sealedAt: string
  replaces?: string
}

const SIG_ALG = { name: 'ECDSA', hash: 'SHA-256' } as const

const RECEIPT_MARK = '--- CLIENT RECEIPT ---'

export interface ClientReceipt {
  verified: boolean
  hash: string
  body: string
}

function receiptBody(text: string) {
  return text.replace(/\r/g, '').split(RECEIPT_MARK)[0].trim()
}

export async function signReceipt(reply: string) {
  const body = receiptBody(reply)
  const hash = await sha256(body)
  const keys = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
  const sig = await crypto.subtle.sign(SIG_ALG, keys.privateKey, enc.encode(body))
  const jwk = await crypto.subtle.exportKey('jwk', keys.publicKey)
  return [
    body,
    '',
    RECEIPT_MARK,
    `SHA-256: ${hash}`,
    `SIGNATURE (ECDSA P-256): ${b64(sig)}`,
    `PUBLIC KEY: ${jwk.x}.${jwk.y}`,
  ].join('\n')
}

export async function verifyReceipt(text: string): Promise<ClientReceipt | null> {
  const clean = text.replace(/\r/g, '')
  if (!clean.includes(RECEIPT_MARK)) return null
  const body = receiptBody(clean)
  const tail = clean.split(RECEIPT_MARK)[1] ?? ''
  const claimed = tail.match(/SHA-256:\s*([0-9a-f]{64})/i)?.[1]
  const sig = tail.match(/SIGNATURE \(ECDSA P-256\):\s*([A-Za-z0-9+/=]+)/)?.[1]
  const pub = tail.match(/PUBLIC KEY:\s*([\w-]+)\.([\w-]+)/)
  const hash = await sha256(body)
  if (!claimed || !sig || !pub || claimed.toLowerCase() !== hash) return { verified: false, hash, body }
  try {
    const key = await crypto.subtle.importKey(
      'jwk',
      { kty: 'EC', crv: 'P-256', x: pub[1], y: pub[2], ext: true },
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify'],
    )
    const ok = await crypto.subtle.verify(SIG_ALG, key, unb64(sig), enc.encode(body))
    return { verified: ok, hash, body }
  } catch {
    return { verified: false, hash, body }
  }
}

export async function createSeal(opts: {
  brief: string
  approval: string
  openItems: string[]
  replaces?: string
}): Promise<SealRecord> {
  const sealedAt = new Date().toISOString()
  const body = [
    'BRIEFREADY SEAL v1',
    `Sealed at: ${sealedAt}`,
    ...(opts.replaces ? [`Replaces seal: ${opts.replaces}`] : []),
    '--- BRIEF ---',
    opts.brief.trim(),
    '--- CLIENT APPROVAL ---',
    opts.approval.trim(),
    '--- OPEN ITEMS ---',
    ...(opts.openItems.length ? opts.openItems.map((o) => `• ${o}`) : ['• none']),
  ].join('\n')
  const hash = await sha256(body)
  const id = sealIdFromHash(hash)
  const keys = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
  const sig = await crypto.subtle.sign(SIG_ALG, keys.privateKey, enc.encode(body))
  const jwk = await crypto.subtle.exportKey('jwk', keys.publicKey)
  const full = [
    body,
    '--- SEAL ---',
    `SEAL: ${id}`,
    `SHA-256: ${hash}`,
    `SIGNATURE (ECDSA P-256): ${b64(sig)}`,
    `PUBLIC KEY: ${jwk.x}.${jwk.y}`,
  ].join('\n')
  return { id, hash, body, full, sealedAt, replaces: opts.replaces }
}

export type SealVerdict =
  | { kind: 'intact'; id: string; signed: boolean }
  | { kind: 'altered'; id: string; changedLines: { line: number; before: string; after: string }[]; signed: boolean }
  | { kind: 'different'; id: string; expected: string }
  | { kind: 'malformed'; reason: string }

export async function verifySeal(text: string, expectedId: string, known: SealRecord[]): Promise<SealVerdict> {
  const idx = text.lastIndexOf('\n--- SEAL ---\n')
  if (idx < 0) return { kind: 'malformed', reason: 'No "--- SEAL ---" block found. Paste the full sealed brief.' }
  const body = text.slice(0, idx).replace(/\r/g, '')
  const tail = text.slice(idx)
  const id = tail.match(/SEAL:\s*(BR-[A-F0-9-]{19})/)?.[1]
  const claimed = tail.match(/SHA-256:\s*([a-f0-9]{64})/)?.[1]
  const sig = tail.match(/SIGNATURE \(ECDSA P-256\):\s*(\S+)/)?.[1]
  const pub = tail.match(/PUBLIC KEY:\s*(\S+)\.(\S+)/)
  if (!id || !claimed) return { kind: 'malformed', reason: 'The SEAL or SHA-256 line is missing or damaged.' }
  if (expectedId.trim() && expectedId.trim().toUpperCase() !== id) {
    return { kind: 'different', id, expected: expectedId.trim().toUpperCase() }
  }
  let signed = false
  if (sig && pub) {
    try {
      const key = await crypto.subtle.importKey(
        'jwk',
        { kty: 'EC', crv: 'P-256', x: pub[1], y: pub[2], ext: true },
        { name: 'ECDSA', namedCurve: 'P-256' },
        false,
        ['verify'],
      )
      signed = await crypto.subtle.verify(SIG_ALG, key, unb64(sig), enc.encode(body))
    } catch {
      signed = false
    }
  }
  const actual = await sha256(body)
  if (actual === claimed && sealIdFromHash(actual) === id) return { kind: 'intact', id, signed }
  const original = known.find((k) => k.id === id)
  const changedLines: { line: number; before: string; after: string }[] = []
  if (original) {
    const a = original.body.split('\n')
    const b = body.split('\n')
    const n = Math.max(a.length, b.length)
    for (let i = 0; i < n; i++) {
      if ((a[i] ?? '') !== (b[i] ?? '')) changedLines.push({ line: i + 1, before: a[i] ?? '', after: b[i] ?? '' })
    }
  }
  return { kind: 'altered', id, changedLines, signed }
}
