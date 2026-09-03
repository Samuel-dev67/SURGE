import JSZip from 'jszip'
import { normalizeText } from '../text-normalizer.js'

function decodeXmlEntities(str) {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
}

function extractTextRuns(slideXml) {
  // Text runs in slide XML live in <a:t>...</a:t> elements. They don't
  // nest, so a simple non-greedy match is safe here and avoids pulling
  // in a full XML parser for this one narrow extraction.
  const matches = [...slideXml.matchAll(/<a:t>([^<]*)<\/a:t>/g)]
  return matches
    .map((m) => decodeXmlEntities(m[1]))
    .filter(Boolean)
    .join(' ')
}

export async function parsePptx(buffer) {
  const zip = await JSZip.loadAsync(buffer)

  const slideFiles = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
    .sort((a, b) => {
      const numA = parseInt(a.match(/slide(\d+)\.xml$/)[1], 10)
      const numB = parseInt(b.match(/slide(\d+)\.xml$/)[1], 10)
      return numA - numB
    })

  if (slideFiles.length === 0) {
    throw Object.assign(new Error("Couldn't find any slides in this presentation."), { code: 'NO_SLIDES' })
  }

  const slideTexts = []
  for (let i = 0; i < slideFiles.length; i++) {
    const xml = await zip.files[slideFiles[i]].async('text')
    const text = extractTextRuns(xml)
    slideTexts.push(`[Slide ${i + 1}]\n${text}`)
  }

  return normalizeText(slideTexts.join('\n\n'))
}
