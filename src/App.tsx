import { useState } from 'react';
import Home from './screens/Home';
import Record from './screens/Record';
import Data from './screens/Data';
import People from './screens/People';
import { todayKey } from './lib/time';

type Tab = 'home' | 'people';
type Overlay = { type: 'record'; date: string } | { type: 'settings' } | null;

const TABS: { key: Tab; label: string; icon: string }[] = [
  { key: 'home', label: '首页', icon: '⌂' },
  { key: 'people', label: '人物', icon: '人' },
];

/**
 * v0.4.0 产品结构：底部两个一级入口——首页与人物。
 * v0.4.14：朴素占位底栏（无悬浮胶囊/液态拖块/整页横滑）。
 * v0.4.16 Deep：图标紫对齐；Tab 改系统式玻璃底栏 + 选中 soft 底；二级页 UINavigation 右推入。
 */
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
    <div className="min-h-full flex flex-col" data-testid="app-root">
      <main className={`flex-1 w-full max-w-[560px] mx-auto px-4 pb-6 ${isPush ? 'pt-2' : 'pt-3'}`}>
        <div key={viewKey} className={isPush ? 'nav-push' : 'nav-fade'}>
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
        <nav className="tab-bar" aria-label="主导航">
          <div className="max-w-[560px] mx-auto grid grid-cols-2">
            {TABS.map((t) => {
              const active = tab === t.key;
              return (
                <button
                  key={t.key}
                  data-testid={`tab-${t.key}`}
                  onClick={() => setTab(t.key)}
                  aria-current={active ? 'page' : undefined}
                  className={`tab-item ${active ? 'is-active' : ''}`}
                >
                  <span className="tab-icon-wrap" aria-hidden>{t.icon}</span>
                  {t.label}
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}
