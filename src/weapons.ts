export type Weapon = 'gun' | 'machine' | 'spread' | 'laser';
export type PowerupType = Exclude<Weapon, 'gun'> | 'shield';

export interface WeaponSpec {
  readonly speed: number
  /** Seconds before a shot runs out */
  readonly life: number
  /** How many times it can be fired before the first of those shots has to be gone */
  readonly limit: number
  /** Seconds between shots */
  readonly reload: number
  /** Shots side by side, across an angle in radians */
  readonly count: number
  readonly across: number
  /** Radians it can miss by, either way */
  readonly wobble: number
  /** Hits it takes off a rock */
  readonly damage: number
  /** Whether it goes on through what it hits */
  readonly pierces: boolean
  /** Whether it keeps firing while the key is held */
  readonly automatic: boolean
}

const GUN: WeaponSpec = { speed: 480, life: 1.1, limit: 4, reload: 0, count: 1, across: 0, wobble: 0, damage: 1, pierces: false, automatic: false };

export const WEAPONS: Readonly<Record<Weapon, WeaponSpec>> = {
  gun: GUN,
  machine: { ...GUN, limit: 8, reload: 0.12, wobble: 0.09, automatic: true },
  spread: { ...GUN, life: 0.7, limit: 2, reload: 0.15, count: 5, across: 0.7 },
  laser: { ...GUN, speed: 1000, life: 0.6, reload: 0.35, damage: 3, pierces: true }
};

export const WEAPON_SECONDS = 12;

export const POWERUPS: Readonly<Record<PowerupType, { name: string, color: string }>> = {
  machine: { name: 'Machine Gun', color: '#ffd76a' },
  spread: { name: 'Spread', color: '#ff8d5c' },
  laser: { name: 'Laser', color: '#7dffb0' },
  shield: { name: 'Shield', color: '#7cc8ff' }
};
