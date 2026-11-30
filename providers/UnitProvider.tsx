import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, ReactNode, useContext, useEffect, useMemo, useState } from 'react';

import { DistanceUnit } from '@/utils/units';

type UnitContextValue = {
  unit: DistanceUnit;
  ready: boolean;
  setUnit: (unit: DistanceUnit) => Promise<void>;
};

const STORAGE_KEY = 'settings:distance-unit';
const UnitContext = createContext<UnitContextValue | undefined>(undefined);

export function UnitProvider({ children }: { children: ReactNode }) {
  const [unit, setUnitState] = useState<DistanceUnit>('km');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((stored) => {
        if (active && (stored === 'km' || stored === 'mi')) setUnitState(stored);
      })
      .catch((error) => console.warn('Could not load distance units:', error))
      .finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, []);

  const value = useMemo<UnitContextValue>(() => ({
    unit,
    ready,
    setUnit: async (nextUnit) => {
      await AsyncStorage.setItem(STORAGE_KEY, nextUnit);
      setUnitState(nextUnit);
    },
  }), [unit, ready]);

  return <UnitContext.Provider value={value}>{children}</UnitContext.Provider>;
}

export function useDistanceUnit(): UnitContextValue {
  const context = useContext(UnitContext);
  if (!context) throw new Error('useDistanceUnit must be used within UnitProvider');
  return context;
}
