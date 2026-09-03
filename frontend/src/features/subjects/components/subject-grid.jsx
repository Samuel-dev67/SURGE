import { motion } from 'framer-motion'
import { SubjectCard } from './subject-card'

export function SubjectGrid({ subjects, materialCounts, onEdit, onDelete }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {subjects.map((subject, i) => (
        <motion.div
          key={subject.id}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, delay: Math.min(i * 0.03, 0.3) }}
        >
          <SubjectCard
            subject={subject}
            materialCount={materialCounts?.[subject.id]}
            onEdit={onEdit}
            onDelete={onDelete}
          />
        </motion.div>
      ))}
    </div>
  )
}
