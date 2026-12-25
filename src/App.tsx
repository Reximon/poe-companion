import { useEffect, useState } from 'react';
import SpiritPanel from './components/SpiritPanel';
import GearPanel from './components/GearPanel';
import BeastsPanel from './components/BeastsPanel';
import { loadState, saveState } from './lib/storage';
import type { BuildState } from './lib/types';

export default function App() {
  const [state, setState] = useState<BuildState>(() => loadState());

  useEffect(() => {
    saveState(state);
  }, [state]);

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <img className="brand-icon" src="/icons/Tame_Beast.webp" alt="" />
          <div>
            <h1>Spirit Zoo</h1>
            <p>Path of Exile 2 · 1.0 · Zoo companion planner (Huntress Spirit Walker)</p>
          </div>
        </div>
        <div className="topbar-meta">
          Datos: poe2db (1.0)
          <br />
          Prioridades y bestias de ejemplo: guía Companion Spirit Walker (Maxroll)
        </div>
      </header>
      <main className="layout">
        <div className="col-left">
          <GearPanel equipment={state.equipment} />
          <SpiritPanel state={state} setState={setState} />
        </div>
        <BeastsPanel state={state} setState={setState} />
      </main>
    </div>
  );
}
