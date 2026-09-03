import { normalizeText } from '../text-normalizer.js'

export async function parseTxt(buffer) {
  const text = buffer.toString('utf-8')
  return normalizeText(text)
}
