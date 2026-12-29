import { useGetBodyWeightStats } from '@/api/generated'
import type { ReminderWindowProps } from '@/reminders/kinds'
import { useLastWeight } from './useLastWeight'
import { RECENT } from './weight'
import { WeightSheet } from './WeightSheet'

/** The entry of today's weight, over Today, with the last one to compare. */
export function WeightWindow({ open, onClose, today }: ReminderWindowProps) {
  const { data } = useGetBodyWeightStats(RECENT)
  const last = useLastWeight(data)
  return open ? (
    <WeightSheet today={today} hint={last} onClose={onClose} />
  ) : null
}
