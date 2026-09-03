import * as React from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { AlertCircle, Loader2 } from 'lucide-react'
import { Topbar } from '@/layouts/topbar'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import * as subjectsApi from '@/features/subjects/subjects-api'
import * as materialsApi from '@/features/materials/materials-api'
import * as studyPlansApi from '@/features/study-plans/study-plans-api'
import { WEEKDAYS } from '@/features/study-plans/plan-options'

const DEFAULT_AVAILABLE_DAYS = [1, 2, 3, 4, 5] // Mon-Fri, a reasonable default a student can change
const DEFAULT_MINUTES_PER_DAY = 30

function todayStr() {
  return new Date().toISOString().slice(0, 10)
}

function inTwoWeeksStr() {
  const d = new Date()
  d.setUTCDate(d.getUTCDate() + 14)
  return d.toISOString().slice(0, 10)
}

/**
 * Sprint 8-14 — Create Plan flow (Part 3). Deliberately one screen, not
 * "an enormous scheduling configuration screen" per the sprint brief:
 * name, what to study (real subjects/materials, not free text), a target
 * date, a start date, which days are available, and minutes/day. All
 * client-side validation mirrors the backend's real validators
 * (isValidPlanTitle/isValidPlanDateRange/isValidAvailableDays/
 * isValidMinutesPerDay/isValidPlanSelection) so the student sees the same
 * rule twice, not two different ones.
 */
export function StudyPlanNewPage() {
  const navigate = useNavigate()

  const [subjects, setSubjects] = React.useState([])
  const [materials, setMaterials] = React.useState([])
  const [loadingOptions, setLoadingOptions] = React.useState(true)

  const [title, setTitle] = React.useState('')
  const [selectedSubjectIds, setSelectedSubjectIds] = React.useState(new Set())
  const [selectedMaterialIds, setSelectedMaterialIds] = React.useState(new Set())
  const [startDate, setStartDate] = React.useState(todayStr())
  const [targetDate, setTargetDate] = React.useState(inTwoWeeksStr())
  const [availableDays, setAvailableDays] = React.useState(new Set(DEFAULT_AVAILABLE_DAYS))
  const [minutesPerDay, setMinutesPerDay] = React.useState(DEFAULT_MINUTES_PER_DAY)

  const [error, setError] = React.useState(null)
  const [submitting, setSubmitting] = React.useState(false)

  React.useEffect(() => {
    Promise.all([subjectsApi.listSubjects(), materialsApi.listMaterials()])
      .then(([subjectsData, materialsData]) => {
        setSubjects(subjectsData.subjects)
        setMaterials(materialsData.materials.filter((m) => m.processing_status === 'completed'))
      })
      .catch(() => {
        setSubjects([])
        setMaterials([])
      })
      .finally(() => setLoadingOptions(false))
  }, [])

  const materialsBySubject = React.useMemo(() => {
    const map = new Map()
    for (const m of materials) {
      if (!map.has(m.subject_id)) map.set(m.subject_id, [])
      map.get(m.subject_id).push(m)
    }
    return map
  }, [materials])

  function toggleSet(set, setSet, value) {
    const next = new Set(set)
    if (next.has(value)) next.delete(value)
    else next.add(value)
    setSet(next)
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError(null)

    if (!title.trim()) {
      setError('Give your plan a name.')
      return
    }
    if (selectedSubjectIds.size === 0 && selectedMaterialIds.size === 0) {
      setError('Select at least one subject or material to study.')
      return
    }
    if (!startDate || !targetDate || targetDate < startDate) {
      setError('The target date cannot be before the start date.')
      return
    }
    if (availableDays.size === 0) {
      setError('Select at least one available study day.')
      return
    }
    if (!Number.isInteger(minutesPerDay) || minutesPerDay < 5 || minutesPerDay > 480) {
      setError('Daily study time must be between 5 and 480 minutes.')
      return
    }

    setSubmitting(true)
    try {
      const { plan } = await studyPlansApi.createStudyPlan({
        title: title.trim(),
        startDate,
        targetDate,
        availableDays: [...availableDays],
        minutesPerDay,
        subjectIds: [...selectedSubjectIds],
        materialIds: [...selectedMaterialIds],
      })
      navigate(`/study-plans/${plan.id}`)
    } catch (err) {
      setError(err.message || 'Something went wrong creating this plan. Please try again.')
      setSubmitting(false)
    }
  }

  const noReadyContent = !loadingOptions && subjects.length === 0 && materials.length === 0

  return (
    <>
      <Topbar title="New Study Plan" />
      <div className="mx-auto max-w-2xl p-6 md:p-8">
        <Card className="p-6">
          {loadingOptions ? (
            <div className="flex items-center justify-center py-16 text-ink-soft dark:text-fog">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          ) : noReadyContent ? (
            <div className="py-10 text-center">
              <p className="text-sm font-medium">Nothing to plan yet</p>
              <p className="mt-1 text-sm text-ink-soft dark:text-fog">
                Create a subject and upload a material first — a plan needs something real to schedule.
              </p>
              <Button as={Link} to="/subjects" variant="outline" size="sm" className="mt-5">
                Go to subjects
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-6">
              <div>
                <label className="mb-1.5 block text-sm font-medium">Plan name</label>
                <Input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Machine Learning Midterm"
                  autoFocus
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium">What do you want to study?</label>
                <div className="max-h-72 space-y-3 overflow-y-auto rounded-lg border border-ink/10 p-3 dark:border-paper/10">
                  {subjects.map((subject) => (
                    <div key={subject.id}>
                      <label className="flex items-center gap-2 text-sm font-medium">
                        <input
                          type="checkbox"
                          checked={selectedSubjectIds.has(subject.id)}
                          onChange={() => toggleSet(selectedSubjectIds, setSelectedSubjectIds, subject.id)}
                        />
                        {subject.name}
                        <span className="text-xs font-normal text-ink-soft dark:text-fog">
                          ({(materialsBySubject.get(subject.id) || []).length} ready)
                        </span>
                      </label>
                      {!selectedSubjectIds.has(subject.id) && (materialsBySubject.get(subject.id) || []).length > 0 && (
                        <div className="mt-1.5 ml-6 space-y-1">
                          {(materialsBySubject.get(subject.id) || []).map((m) => (
                            <label key={m.id} className="flex items-center gap-2 text-xs text-ink-soft dark:text-fog">
                              <input
                                type="checkbox"
                                checked={selectedMaterialIds.has(m.id)}
                                onChange={() => toggleSet(selectedMaterialIds, setSelectedMaterialIds, m.id)}
                              />
                              {m.original_filename}
                            </label>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
                <p className="mt-1.5 text-xs text-ink-soft dark:text-fog">
                  Selecting a subject includes every ready material in it. Individually pick materials for finer control.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1.5 block text-sm font-medium">Start date</label>
                  <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} min={todayStr()} />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-medium">Target / exam date</label>
                  <Input type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} min={startDate} />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium">Available days</label>
                <div className="flex flex-wrap gap-1.5">
                  {WEEKDAYS.map((day) => (
                    <button
                      key={day.value}
                      type="button"
                      onClick={() => toggleSet(availableDays, setAvailableDays, day.value)}
                      className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                        availableDays.has(day.value)
                          ? 'bg-indigo text-paper'
                          : 'bg-ink/5 text-ink-soft hover:bg-ink/10 dark:bg-paper/10 dark:text-fog dark:hover:bg-paper/15'
                      }`}
                    >
                      {day.short}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium">Minutes per study day</label>
                <Input
                  type="number"
                  min={5}
                  max={480}
                  value={minutesPerDay}
                  onChange={(e) => setMinutesPerDay(Number(e.target.value))}
                  className="max-w-[140px]"
                />
              </div>

              {error && (
                <div className="flex items-start gap-2 rounded-lg bg-error-soft px-3.5 py-3 text-sm text-error dark:bg-error/15">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-3">
                <Button type="button" variant="ghost" onClick={() => navigate(-1)} disabled={submitting}>
                  Cancel
                </Button>
                <Button type="submit" disabled={submitting}>
                  {submitting ? 'Building your schedule…' : 'Create plan'}
                </Button>
              </div>
            </form>
          )}
        </Card>
      </div>
    </>
  )
}
