import { createContext, useContext } from 'react';
import type { ReactNode } from 'react';

export type StorageBootState =
  | { status: 'pending' }
  | { status: 'ready' }
  | { status: 'error'; message: string };

const StorageBootContext = createContext<StorageBootState>({ status: 'pending' });

export function StorageBootProvider({
  value,
  children,
}: {
  value: StorageBootState;
  children: ReactNode;
}) {
  return (
    <StorageBootContext.Provider value={value}>
      {children}
    </StorageBootContext.Provider>
  );
}

export function useStorageBoot(): StorageBootState {
  return useContext(StorageBootContext);
}
