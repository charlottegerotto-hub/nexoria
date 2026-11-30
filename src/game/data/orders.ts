/**
 * « Ordres tactiques » — limited player interventions during combat.
 * The player brings up to MAX_ORDERS_PER_BATTLE orders; each can be used once.
 */
import type { EffectDef, TacticalOrderId } from '../types';

export interface TacticalOrderDefinition {
  id: TacticalOrderId;
  nameKey: string;
  descKey: string;
  icon: string;
  /** Effects applied with the player team as allies. `target` orders mark an enemy. */
  effects: EffectDef[];
  needsTarget?: boolean;
}

export const MAX_ORDERS_PER_BATTLE = 2;

export const ORDER_LIST: TacticalOrderDefinition[] = [
  {
    id: 'focus', nameKey: 'order.focus.name', descKey: 'order.focus.desc', icon: '⚔',
    effects: [{ kind: 'status', target: 'allAllies', status: 'atkUp', duration: 2, value: 0.3 }],
  },
  {
    id: 'shield', nameKey: 'order.shield.name', descKey: 'order.shield.desc', icon: '⛨',
    effects: [{ kind: 'shield', target: 'allAllies', power: 0.15, scaling: 'targetMaxHp' }],
  },
  {
    id: 'surge', nameKey: 'order.surge.name', descKey: 'order.surge.desc', icon: '⚡',
    effects: [{ kind: 'energy', target: 'allAllies', amount: 40 }],
  },
  {
    id: 'regroup', nameKey: 'order.regroup.name', descKey: 'order.regroup.desc', icon: '⛉',
    effects: [
      { kind: 'cleanse', target: 'allAllies', count: 1 },
      { kind: 'status', target: 'allAllies', status: 'defUp', duration: 2, value: 0.35 },
    ],
  },
  {
    id: 'target', nameKey: 'order.target.name', descKey: 'order.target.desc', icon: '◎', needsTarget: true,
    effects: [{ kind: 'status', target: 'eventTarget', status: 'mark', duration: 3, value: 0.2 }],
  },
];

export const ORDERS: Record<TacticalOrderId, TacticalOrderDefinition> = Object.fromEntries(
  ORDER_LIST.map((o) => [o.id, o]),
) as Record<TacticalOrderId, TacticalOrderDefinition>;

export const DEFAULT_ORDERS: TacticalOrderId[] = ['shield', 'focus'];
