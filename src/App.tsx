import { useEffect, useRef, useState } from 'react';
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

  // v0.4.9 提出、v0.4.10 重做：左右滑动切换一级页。
  // v0.4.12：按所有者反馈把方向改对——右滑去人物、左滑回首页（v0.4.10 是反的）。
  // v0.4.9 用 React onTouchEnd 在抬手时判定（72px），真机实测滑不动——真手指滑动多被浏览器
  // 当滚动接管、touchend 时机与坐标都不可靠。v0.4.10 改原生监听 + touchmove 中途触发：
  // 横向滑过 48px 且明显横向就立刻切页（不等抬手，像原生 Tab 栏），一次手势只切一次；
  // 竖向滚动、输入区手势、二级页打开时不触发。
  const rootRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef({ overlay: false, tab });
  stateRef.current = { overlay: !!overlay, tab };
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    let start: { x: number; y: number; ok: boolean } | null = null;
    let fired = false;
    const onStart = (e: TouchEvent) => {
      const t = e.touches[0];
      if (!t) { start = null; return; }
      const target = e.target as HTMLElement;
      start = { x: t.clientX, y: t.clientY, ok: !target.closest('input, textarea, select, [contenteditable="true"]') };
      fired = false;
    };
    const onMove = (e: TouchEvent) => {
      if (!start || !start.ok || fired || stateRef.current.overlay) return;
      const t = e.touches[0];
      if (!t) return;
      const dx = t.clientX - start.x;
      const dy = t.clientY - start.y;
      if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
      fired = true;
      setTab(dx < 0 ? 'home' : 'people');
    };
    const onEnd = () => { start = null; };
    el.addEventListener('touchstart', onStart, { passive: true });
    el.addEventListener('touchmove', onMove, { passive: true });
    el.addEventListener('touchend', onEnd);
    el.addEventListener('touchcancel', onEnd);
    return () => {
      el.removeEventListener('touchstart', onStart);
      el.removeEventListener('touchmove', onMove);
      el.removeEventListener('touchend', onEnd);
      el.removeEventListener('touchcancel', onEnd);
    };
  }, []);

  return (
    <div className="min-h-full flex flex-col" data-testid="app-root" ref={rootRef}>
      {/* touch-action:pan-y —— 主内容区只交给浏览器竖滑；横向留给下方原生 touch 切页（真机 Safari 上比全局 manipulation 更稳） */}
      <main className={`main-pan-y flex-1 w-full max-w-[560px] mx-auto px-4 pt-5 ${overlay ? 'pb-6' : 'pb-[104px]'}`}>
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
        <nav className="tabbar-glass glass-surface" aria-label="主导航">
          <div className="relative grid grid-cols-2 py-1">
            <span aria-hidden="true" className="nav-pill" style={{ transform: tab === 'people' ? 'translateX(calc(100% + 8px))' : 'translateX(0)' }} />
            {TABS.map((t) => (
              <button
                key={t.key}
                data-testid={`tab-${t.key}`}
                onClick={() => setTab(t.key)}
                className={`tabbtn relative flex flex-col items-center justify-center gap-0.5 text-[11px] ${tab === t.key ? 'text-[#007aff] font-medium' : 'text-[rgb(var(--c-ink))]/60'}`}
              >
                <span className="text-[19px] leading-none">{t.icon}</span>
                {t.label}
              </button>
            ))}
          </div>
        </nav>
      )}
    </div>
  );
}
