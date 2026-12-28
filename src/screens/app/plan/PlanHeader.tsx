import React from 'react';
import { TouchableOpacity } from 'react-native';
import { XCircle } from 'phosphor-react-native';
import { GlassHeader } from '../../../components/GlassHeader';
import colors from '../../../constants/colors';

export function weekdayOf(iso: string): string {
  return new Date(`${iso}T00:00:00`).toLocaleDateString('en-US', { weekday: 'long' });
}

export function isoDaysFromToday(offset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d.toISOString().slice(0, 10);
}

/** "Wednesday, December 25" — a natural, unambiguous phrase for the target
 * date. day_plan.py's `_create` trusts the model's own `date` field in its
 * structured output with no reconciliation against what the client actually
 * asked for (confirmed by reading _create/_plan_date directly) — a model
 * that infers "tomorrow" on its own can land on a different calendar day
 * than the one this screen is keyed on, silently orphaning the plan under a
 * date nothing ever looks up again. Stating the date explicitly in every
 * plan-related message is the cheap mitigation available from here; the real
 * fix is a reconciliation check on the backend (see day_plan.py). */
export function naturalDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  const weekday = d.toLocaleDateString('en-US', { weekday: 'long' });
  const month = d.toLocaleDateString('en-US', { month: 'long' });
  return `${weekday}, ${month} ${d.getDate()}`;
}

function eyebrowFor(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  const weekday = d.toLocaleDateString('en-US', { weekday: 'long' });
  const day = d.getDate();
  const month = d.toLocaleDateString('en-US', { month: 'short' });
  return `Plan · ${weekday} ${day} ${month}`;
}

/** Eyebrow + circular close, matching the mockup's header across every Plan
 * Your Day screen — GlassHeader uppercases `subtitle` for us. There's no real
 * back-stack here (every screen's "back" has always just exited the whole
 * modal — see PlanYourDayModal's navProps), so a close icon is the honest
 * affordance, not a regression from the old back-arrow. */
export function PlanHeader({ date, eyebrow, onClose }: { date?: string; eyebrow?: string; onClose: () => void }) {
  return (
    <GlassHeader
      subtitle={eyebrow ?? (date ? eyebrowFor(date) : 'Plan your day')}
      rightAction={(
        <TouchableOpacity onPress={onClose} hitSlop={8}>
          <XCircle size={24} color={colors.paper} weight="regular" />
        </TouchableOpacity>
      )}
    />
  );
}
