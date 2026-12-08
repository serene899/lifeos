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
 * v0.4.0 产品结构（所有者改版指令）：底部只保留两个一级入口——首页（人生K线图）与人物。
 * 记录是首页的辅助操作（二级页，保存后回首页）；数据管理收进首页右上角的设置入口（二级页）。
 *
 * v0.4.14 导航重做（所有者 2026-12-09 指令）：此前逐版叠加的「优化」全部删除——
 * 悬浮玻璃胶囊（v0.4.8）、整页左右滑动切页（v0.4.9–v0.4.12）、3D 液态指示块（v0.4.13）。
 * 新底栏回到朴素形态：占位式吸底（不遮内容）、只有点按切换、选中变主题紫加粗，没有滑动块。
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

  return (
    <div className="min-h-full flex flex-col" data-testid="app-root">
      <main className="flex-1 w-full max-w-[560px] mx-auto px-4 pt-5 pb-6">
        <div key={viewKey} className="screen-anim">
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
        <nav className="sticky bottom-0 safe-bottom border-t border-black/5 dark:border-white/10 bg-[rgb(var(--c-card))]/90 backdrop-blur-xl" aria-label="主导航">
          <div className="max-w-[560px] mx-auto grid grid-cols-2">
            {TABS.map((t) => {
              const active = tab === t.key;
              return (
                <button
                  key={t.key}
                  data-testid={`tab-${t.key}`}
                  onClick={() => setTab(t.key)}
                  aria-current={active ? 'page' : undefined}
                  className={`pressable flex min-h-[52px] flex-col items-center justify-center gap-0.5 text-[11.5px] transition-transform duration-150 [transition-timing-function:var(--ease-spring-soft)] ${active ? 'text-[color:var(--accent)] font-semibold' : 'text-[rgb(var(--c-ink))]/55'}`}
                >
                  <span className="text-[20px] leading-none" aria-hidden>{t.icon}</span>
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
