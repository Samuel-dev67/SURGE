import {
  BookOpen,
  Calculator,
  FlaskConical,
  Globe,
  Landmark,
  Palette,
  Music2,
  Code2,
  Dna,
  Atom,
  Scale,
  Languages,
} from 'lucide-react'

export const subjectIcons = [
  { key: 'book-open', icon: BookOpen, label: 'General' },
  { key: 'calculator', icon: Calculator, label: 'Math' },
  { key: 'flask-conical', icon: FlaskConical, label: 'Science' },
  { key: 'globe', icon: Globe, label: 'Geography' },
  { key: 'landmark', icon: Landmark, label: 'History' },
  { key: 'palette', icon: Palette, label: 'Art' },
  { key: 'music', icon: Music2, label: 'Music' },
  { key: 'code', icon: Code2, label: 'Computer Science' },
  { key: 'dna', icon: Dna, label: 'Biology' },
  { key: 'atom', icon: Atom, label: 'Physics' },
  { key: 'scale', icon: Scale, label: 'Law' },
  { key: 'languages', icon: Languages, label: 'Languages' },
]

export const subjectColors = [
  { key: 'indigo', value: '#5B6EF5' },
  { key: 'coral', value: '#F26D6D' },
  { key: 'amber', value: '#F2B84C' },
  { key: 'teal', value: '#4CC2B0' },
  { key: 'violet', value: '#9B6EF2' },
  { key: 'rose', value: '#F26DAE' },
  { key: 'lime', value: '#A8D62B' },
  { key: 'slate', value: '#6B7280' },
]

export function getSubjectIcon(key) {
  return subjectIcons.find((i) => i.key === key)?.icon || subjectIcons[0].icon
}
