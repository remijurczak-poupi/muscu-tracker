import { useEffect, useMemo, useRef, useState } from 'react'
import { useActiveSession } from '../hooks/useActiveSession'
import { useSessionSets } from '../hooks/useSessionSets'
import { useExercises, useGyms, useActivities, useTemplates, useExerciseGymLinks } from '../hooks/useData'
import { useElapsed } from '../hooks/useElapsed'
import { useOutboxStatus } from '../hooks/useOutboxStatus'
import { useRestAlerts } from '../hooks/useRestAlerts'
import { usePushSubscription } from '../hooks/usePushSubscription'
import ExerciseBlock from '../components/ExerciseBlock'
import AddExercisePicker from '../components/AddExercisePicker'
import RestTimer from '../components/RestTimer'
import { formatDuration, formatDateTime } from '../lib/time'
import { SPORTS, sportIcon, sportLabel } from '../lib/sports'

const REST_TARGET_KEY = 'muscu-tracker-rest-target'
const DEFAULT_REST_TARGET = 90

function tabClass(active: boolean): string {
  return `flex-1 rounded-lg px-3 py-2.5 text-sm font-semibold ${
    active ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-400'
  }`
}

export default function Home() {
  const [mode, setMode] = useState<'muscu' | 'sport'>('muscu')
  const { session, loading: sessionLoading, startSession, setGym, endSession, cancelSession } = useActiveSession()
  const { gyms, addGym } = useGyms()
  const { exercises, addExercise } = useExercises()
  const { templates, addTemplate } = useTemplates()
  const { sets, pendingIds, addSet, removeSet } = useSessionSets(session?.id ?? null)
  const { exerciseIds: linkedExerciseIds, linkExercise } = useExerciseGymLinks(session?.gym_id ?? null)
  const [selectedGym, setSelectedGym] = useState<string>('')
  const [sessionExerciseIds, setSessionExerciseIds] = useState<string[]>([])
  const [starting, setStarting] = useState(false)
  const startingRef = useRef(false)

  const exerciseIdsInSession = useMemo(() => {
    const fromSets = sets.map((s) => s.exercise_id)
    return Array.from(new Set([...fromSets, ...sessionExerciseIds]))
  }, [sets, sessionExerciseIds])

  const templatesForSelectedGym = useMemo(
    () => templates.filter((t) => t.gym_id === selectedGym),
    [templates, selectedGym],
  )

  const lastSetAt = useMemo(() => {
    if (sets.length === 0) return null
    return Math.max(...sets.map((s) => new Date(s.created_at).getTime()))
  }, [sets])
  const restElapsed = useElapsed(lastSetAt)
  const totalElapsed = useElapsed(session ? new Date(session.started_at).getTime() : null)

  const [restTarget, setRestTarget] = useState(() => {
    try {
      const stored = Number(localStorage.getItem(REST_TARGET_KEY))
      return stored > 0 ? stored : DEFAULT_REST_TARGET
    } catch {
      return DEFAULT_REST_TARGET
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(REST_TARGET_KEY, String(restTarget))
    } catch {
      // stockage indisponible, tant pis
    }
  }, [restTarget])
  useRestAlerts(session?.id ?? null, lastSetAt, restTarget)
  const push = usePushSubscription()

  const gym = gyms.find((g) => g.id === session?.gym_id)
  const outbox = useOutboxStatus()

  return (
    <div className="mx-auto max-w-lg px-4 pb-28 pt-6">
      <div className="mb-4 flex gap-2">
        <button type="button" onClick={() => setMode('muscu')} className={tabClass(mode === 'muscu')}>
          🏋️ Musculation
        </button>
        <button type="button" onClick={() => setMode('sport')} className={tabClass(mode === 'sport')}>
          🏃 Autre sport
        </button>
      </div>

      {mode === 'sport' ? (
        <SportLogger />
      ) : sessionLoading ? (
        <div className="py-12 text-center text-slate-500">Chargement…</div>
      ) : !session ? (
        <div className="flex flex-col items-center gap-4 py-8">
          <h1 className="text-xl font-bold text-white">Prêt à t'entraîner ?</h1>
          <div className="w-full max-w-xs">
            <label className="mb-1 block text-xs text-slate-400">Salle (optionnel)</label>
            <select
              value={selectedGym}
              onChange={(e) => setSelectedGym(e.target.value)}
              className="mb-3 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-white"
            >
              <option value="">—</option>
              {gyms.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
            <GymQuickAdd onAdd={addGym} />
            <button
              type="button"
              disabled={starting}
              onClick={async () => {
                if (startingRef.current) return
                startingRef.current = true
                setStarting(true)
                try {
                  await startSession(selectedGym || null)
                } finally {
                  startingRef.current = false
                  setStarting(false)
                }
              }}
              className="mt-4 w-full rounded-lg bg-indigo-600 py-3 font-semibold text-white disabled:opacity-50"
            >
              {starting ? 'Démarrage…' : 'Démarrer la séance'}
            </button>

            {selectedGym && templatesForSelectedGym.length === 0 && templates.length > 0 && (
              <p className="mt-4 text-xs text-slate-500">Aucun template pour cette salle.</p>
            )}
            {selectedGym && templatesForSelectedGym.length > 0 && (
              <div className="mt-5">
                <p className="mb-1.5 text-xs text-slate-400">Ou depuis un template</p>
                <div className="flex flex-col gap-1.5">
                  {templatesForSelectedGym.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      disabled={starting}
                      onClick={async () => {
                        if (startingRef.current) return
                        startingRef.current = true
                        setStarting(true)
                        try {
                          await startSession(selectedGym || null)
                          setSessionExerciseIds(t.exercise_ids)
                        } finally {
                          startingRef.current = false
                          setStarting(false)
                        }
                      }}
                      className="w-full rounded-md border border-slate-700 bg-slate-900/60 px-3 py-2 text-left text-sm text-slate-200 disabled:opacity-50"
                    >
                      {t.name} <span className="text-xs text-slate-500">({t.exercise_ids.length} exos)</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        <>
          <div className="sticky top-0 z-10 -mx-4 bg-slate-950/95 px-4 pb-3 pt-2 backdrop-blur">
            {(!outbox.online || outbox.count > 0) && (
              <p className="mb-2 rounded-md bg-amber-500/10 px-2 py-1 text-xs text-amber-300">
                {!outbox.online ? '📴 Hors-ligne' : '🔄 Synchronisation'}
                {outbox.count > 0 ? ` — ${outbox.count} en attente` : ' — tout est enregistré localement'}
              </p>
            )}
            {push.state === 'default' && (
              <button
                type="button"
                onClick={() => void push.subscribe()}
                className="mb-2 w-full rounded-md bg-indigo-500/10 px-2 py-1.5 text-xs text-indigo-300"
              >
                🔔 Activer les notifications pour le chrono de repos
              </button>
            )}
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h1 className="text-lg font-bold text-white">Séance en cours</h1>
                <p className="text-xs text-slate-500">
                  Durée totale : <span className="tabular-nums">{formatDuration(totalElapsed)}</span>
                </p>
                <select
                  value={session.gym_id ?? ''}
                  onChange={(e) => void setGym(e.target.value || null)}
                  className={`mt-0.5 rounded-md border border-slate-700 bg-slate-950 px-1.5 py-0.5 text-xs ${
                    gym ? 'text-slate-400' : 'text-amber-400'
                  }`}
                >
                  <option value="">Choisir une salle…</option>
                  {gyms.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
                {exerciseIdsInSession.length > 0 && (
                  <button
                    type="button"
                    onClick={async () => {
                      const name = window.prompt('Nom du template ?')
                      if (name && name.trim()) await addTemplate(name.trim(), exerciseIdsInSession, session.gym_id)
                    }}
                    className="mt-0.5 text-xs text-indigo-400 underline"
                  >
                    💾 Enregistrer comme template
                  </button>
                )}
              </div>
              <div className="flex flex-col items-end gap-1">
                <button
                  type="button"
                  onClick={() => {
                    if (confirm('Terminer la séance ?')) endSession()
                  }}
                  className="rounded-md bg-emerald-600/90 px-3 py-2 text-sm font-semibold text-white"
                >
                  Terminer
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (confirm('Annuler et supprimer définitivement cette séance et tout ce qui a été enregistré dedans ? Impossible à annuler.')) {
                      cancelSession()
                    }
                  }}
                  className="text-xs text-slate-500 underline hover:text-red-400"
                >
                  Annuler la séance
                </button>
              </div>
            </div>

            {lastSetAt !== null && (
              <RestTimer elapsed={restElapsed} target={restTarget} onTargetChange={setRestTarget} />
            )}
          </div>

          <div className="flex flex-col gap-4">
            {exerciseIdsInSession.map((exId) => {
              const exercise = exercises.find((e) => e.id === exId)
              if (!exercise) return null
              return (
                <ExerciseBlock
                  key={exId}
                  exercise={exercise}
                  gymId={session.gym_id}
                  sets={sets.filter((s) => s.exercise_id === exId)}
                  pendingIds={pendingIds}
                  sessionRestElapsed={lastSetAt !== null ? restElapsed : null}
                  onAddSet={addSet}
                  onRemoveSet={removeSet}
                  onRemoveExercise={() => setSessionExerciseIds((ids) => ids.filter((id) => id !== exId))}
                />
              )
            })}

            <AddExercisePicker
              exercises={exercises}
              excludeIds={exerciseIdsInSession}
              gymId={session.gym_id}
              linkedExerciseIds={linkedExerciseIds}
              onPick={(id) => setSessionExerciseIds((ids) => [...ids, id])}
              onCreate={(name, muscleGroup) => addExercise(name, muscleGroup, session.gym_id)}
              onLinkExisting={linkExercise}
            />
          </div>
        </>
      )}
    </div>
  )
}

function GymQuickAdd({ onAdd }: { onAdd: (name: string) => Promise<void> }) {
  const [name, setName] = useState('')
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault()
        if (!name.trim()) return
        await onAdd(name.trim())
        setName('')
      }}
      className="flex gap-2"
    >
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Nouvelle salle"
        className="flex-1 rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500"
      />
      <button type="submit" className="rounded-md bg-slate-800 px-3 py-2 text-sm text-white">
        +
      </button>
    </form>
  )
}

function toLocalInputValue(d: Date): string {
  const pad = (n: number) => n.toString().padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function SportLogger() {
  const { activities, addActivity, removeActivity } = useActivities(5)
  const [sport, setSport] = useState(SPORTS[0].key)
  const [durH, setDurH] = useState('')
  const [durM, setDurM] = useState('')
  const [durS, setDurS] = useState('')
  const [distance, setDistance] = useState('')
  const [date, setDate] = useState(() => toLocalInputValue(new Date()))
  const [saving, setSaving] = useState(false)

  const def = SPORTS.find((s) => s.key === sport) ?? SPORTS[0]
  const totalSeconds =
    (parseInt(durH || '0', 10) || 0) * 3600 + (parseInt(durM || '0', 10) || 0) * 60 + (parseInt(durS || '0', 10) || 0)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (totalSeconds <= 0) return
    const km = def.hasDistance && distance ? parseFloat(distance) : null
    setSaving(true)
    try {
      await addActivity({
        sport,
        startedAt: new Date(date).toISOString(),
        durationSeconds: totalSeconds,
        distanceKm: km,
      })
      setDurH('')
      setDurM('')
      setDurS('')
      setDistance('')
      setDate(toLocalInputValue(new Date()))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <form onSubmit={submit} className="mb-6 rounded-xl border border-slate-800 bg-slate-900/60 p-4">
        <div className="mb-3 flex flex-wrap gap-2">
          {SPORTS.map((s) => (
            <button
              key={s.key}
              type="button"
              onClick={() => setSport(s.key)}
              className={`rounded-lg px-3 py-2 text-sm ${
                sport === s.key ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300'
              }`}
            >
              {s.icon} {s.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col text-xs text-slate-400">
            Durée
            <span className="mt-1 flex items-center gap-1">
              <input
                type="number"
                inputMode="numeric"
                min={0}
                value={durH}
                onChange={(e) => setDurH(e.target.value)}
                placeholder="0"
                className="w-14 rounded-md border border-slate-700 bg-slate-950 px-2 py-2 text-white"
              />
              <span className="text-slate-500">h</span>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                max={59}
                value={durM}
                onChange={(e) => setDurM(e.target.value)}
                placeholder="00"
                className="w-14 rounded-md border border-slate-700 bg-slate-950 px-2 py-2 text-white"
              />
              <span className="text-slate-500">min</span>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                max={59}
                value={durS}
                onChange={(e) => setDurS(e.target.value)}
                placeholder="00"
                className="w-14 rounded-md border border-slate-700 bg-slate-950 px-2 py-2 text-white"
              />
              <span className="text-slate-500">s</span>
            </span>
          </label>

          {def.hasDistance && (
            <label className="flex flex-col text-xs text-slate-400">
              Distance (km)
              <input
                type="number"
                step="0.1"
                inputMode="decimal"
                value={distance}
                onChange={(e) => setDistance(e.target.value)}
                className="mt-1 w-24 rounded-md border border-slate-700 bg-slate-950 px-2 py-2 text-white"
              />
            </label>
          )}

          <label className="flex flex-col text-xs text-slate-400">
            Quand
            <input
              type="datetime-local"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="mt-1 rounded-md border border-slate-700 bg-slate-950 px-2 py-2 text-white"
            />
          </label>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="mt-4 w-full rounded-lg bg-indigo-600 py-2.5 font-semibold text-white disabled:opacity-50"
        >
          {saving ? 'Enregistrement…' : 'Enregistrer'}
        </button>
      </form>

      {activities.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-xs uppercase tracking-wide text-slate-500">Dernières activités</p>
          {activities.map((a) => (
            <div
              key={a.id}
              className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/60 px-4 py-3"
            >
              <div className="text-sm text-slate-200">
                <span className="mr-1">{sportIcon(a.sport)}</span>
                <span className="font-semibold">{sportLabel(a.sport)}</span>
                <span className="text-slate-500"> · {formatDuration(a.duration_seconds)}</span>
                {a.distance_km !== null && <span className="text-slate-500"> · {a.distance_km} km</span>}
                <p className="text-xs text-slate-600">{formatDateTime(a.started_at)}</p>
              </div>
              <button
                type="button"
                onClick={() => removeActivity(a.id)}
                className="text-slate-500 hover:text-red-400"
                aria-label="Supprimer"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
