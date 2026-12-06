export type DataChangeScope =
  | 'activities'
  | 'finance'
  | 'khata'
  | 'bills'
  | 'ratebook'
  | 'plots'
  | 'crops'
  | 'harvests'
  | 'market'
  | 'crates'
  | 'phi'
  | 'glut'
  | 'dairy'
  | 'customer'
  | 'orders'
  | 'alarms'
  | 'profile'
  | 'backup'
  | 'all';

type DataChangeListener = (scope: DataChangeScope) => void;

const listeners = new Set<DataChangeListener>();

/**
 * Broadcasts a local SQLite mutation so every mounted screen (Home, Diary,
 * Vaani Saved Strip, Records, Market, Quick Bill) refreshes in real time.
 */
export function notifyDataChanged(scope: DataChangeScope = 'all'): void {
  for (const listener of listeners) {
    try {
      listener(scope);
    } catch {
      // Never allow one subscriber failure to break a SQLite write
    }
  }
}

export function subscribeDataChanged(listener: DataChangeListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
