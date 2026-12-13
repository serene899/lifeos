import { useState } from 'react';
import Home from './screens/Home';
import Record from './screens/Record';
import Data from './screens/Data';
import People from './screens/People';
import { todayKey } from './lib/time';

type Tab = 'home' | 'people';
type Overlay = { type: 'record'; date: string } | { type: 'settings' } | null;

const TABS: { key: Tab; label: string }[] = [
  { key: 'home', label: '首页' },
  { key: 'people', label: '人物' },
];

function TabIcon({ tab, active }: { tab: Tab; active: boolean }) {
  const common = {
    width: 21,
    height: 21,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: active ? 2 : 1.7,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  };
  if (tab === 'home') {
    return (
      <svg {...common}>
        <path d="M4 11.2 12 4l8 7.2" />
        <path d="M6.5 9.8V20h11V9.8" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <circle cx="12" cy="8.2" r="3.6" />
      <path d="M5 20c1.2-3.2 3.8-4.6 7-4.6s5.8 1.4 7 4.6" />
    </svg>
  );
}

export default function App() {
  const [tab, setTab] = useState<Tab>('home');
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [recordDate, setRecordDate] = useState<string>(todayKey());

  const goRecord = (date: string) => {
    setRecordDate(date);
    setOverlay({ type: 'record', date });
  };
  const closeOverlay = () => setOverlay(null);
  const viewKey = overlay?.type === 'record' ? 'record' : overlay?.type === 'settings' ? 'settings' : tab;
  const isPush = Boolean(overlay);

  return (
    <div className="native-shell" data-testid="app-root">
      <main key={viewKey} className={`native-content ${isPush ? 'sheet-page' : ''}`}>
        <div className={`w-full max-w-[560px] mx-auto px-4 py-4 ${isPush ? '' : 'screen-anim'}`}>
          {overlay?.type === 'record' ? (
            <Record key={recordDate} date={recordDate} onDateChange={setRecordDate} onBack={closeOverlay} />
          ) : overlay?.type === 'settings' ? (
            <Data goRecord={goRecord} onBack={closeOverlay} />
          ) : tab === 'home' ? (
            <Home goRecord={goRecord} openSettings={() => setOverlay({ type: 'settings' })} />
          ) : (
            <People goRecord={goRecord} />
          )}
        </div>
      </main>
      {!overlay && (
        <nav className="native-bar" aria-label="主导航" data-testid="tab-bar">
          {TABS.map(t => (
            <button key={t.key} data-testid={`tab-${t.key}`}
              aria-current={tab === t.key ? 'page' : undefined} onClick={() => setTab(t.key)}>
              <TabIcon tab={t.key} active={tab === t.key} />
              <span>{t.label}</span>
            </button>
          ))}
        </nav>
      )}
    </div>
  );
}
