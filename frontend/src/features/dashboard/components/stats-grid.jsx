import { motion } from 'framer-motion'
import { StatCard } from './stat-card'

export function StatsGrid({ stats }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {stats.map((stat, i) => (
        <motion.div
          key={stat.key}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: i * 0.04 }}
        >
          <StatCard {...stat} />
        </motion.div>
      ))}
    </div>
  )
}
