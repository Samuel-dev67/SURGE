import { motion } from 'framer-motion'
import { MaterialCard } from './material-card'

export function MaterialGrid({ materials, onRename, onDelete, onDownload }) {
  return (
    <div className="space-y-3">
      {materials.map((material, i) => (
        <motion.div
          key={material.id}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, delay: Math.min(i * 0.03, 0.25) }}
        >
          <MaterialCard
            material={material}
            onRename={onRename}
            onDelete={onDelete}
            onDownload={onDownload}
          />
        </motion.div>
      ))}
    </div>
  )
}
