import mammoth from 'mammoth'
import { normalizeText } from '../text-normalizer.js'

export async function parseDocx(buffer) {
  const result = await mammoth.extractRawText({ buffer })
  return normalizeText(result.value || '')
}
