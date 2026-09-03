import { Waypoints, GitBranch, ListTree, Columns3 } from 'lucide-react'

// Mirrors backend/src/utils/validators.js's VISUAL_TYPES — kept in sync
// manually since the frontend and backend are separate bundles, same
// convention as quiz-options.js/flashcard-options.js already use.
export const VISUAL_TYPES = [
  {
    id: 'concept_map',
    label: 'Concept Map',
    description: 'Key concepts and how they relate to one another.',
    icon: Waypoints,
  },
  {
    id: 'flowchart',
    label: 'Process / Flowchart',
    description: 'The steps of a process, in order.',
    icon: GitBranch,
  },
  {
    id: 'hierarchy',
    label: 'Hierarchy',
    description: 'How ideas nest under broader parent concepts.',
    icon: ListTree,
  },
  {
    id: 'compare_contrast',
    label: 'Compare & Contrast',
    description: 'Two things from the material, side by side.',
    icon: Columns3,
  },
]

export function getVisualTypeMeta(id) {
  return VISUAL_TYPES.find((t) => t.id === id) || null
}
