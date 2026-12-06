import { useEffect, useLayoutEffect, useRef, useState } from 'react';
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

const NAV_PAD = 6;
const NAV_GAP = 4;
const DRAG_THRESHOLD = 6;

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
  // v0.4.12：右滑去人物、左滑回首页（方向已按所有者反馈改正，勿回滚）。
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
      // 底栏自己有拖动手势，页面横向切页不在底栏上触发
      start = {
        x: t.clientX,
        y: t.clientY,
        ok: !target.closest('input, textarea, select, [contenteditable="true"], nav[aria-label="主导航"]'),
      };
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

  // v0.4.13：底栏对齐阅迹——悬浮玻璃胶囊 + 3D 液态指示块（拖动拉伸/倾斜、弹簧吸附）
  const barRef = useRef<HTMLDivElement>(null);
  const [segW, setSegW] = useState(0);
  const [drag, setDragState] = useState<{ x: number; stretch: number; skew: number } | null>(null);
  const dragRef = useRef<{ x: number; stretch: number; skew: number } | null>(null);
  const [pressed, setPressed] = useState(false);
  const tabRef = useRef(tab);
  tabRef.current = tab;
  const suppressClickAt = useRef(0);

  useLayoutEffect(() => {
    const el = barRef.current;
    if (!el) return;
    const measure = () => setSegW(Math.max(0, (el.clientWidth - NAV_PAD * 2 - NAV_GAP * (TABS.length - 1)) / TABS.length));
    measure();
    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  const step = segW + NAV_GAP;
  const activeIdx = TABS.findIndex((t) => t.key === tab);
  const dragging = drag !== null;
  const pillX = drag ? drag.x : activeIdx * step;
  const pillStretch = drag ? drag.stretch : 1;
  const pillSkew = drag ? drag.skew : 0;

  function setDrag(v: { x: number; stretch: number; skew: number } | null) {
    dragRef.current = v;
    setDragState(v);
  }

  function onNavPointerDown(e: React.PointerEvent) {
    if (!segW || e.button > 0) return;
    setPressed(true);
    const idx = TABS.findIndex((t) => t.key === tabRef.current);
    const d = { startX: e.clientX, baseX: idx * step, moved: false, lastX: e.clientX, lastT: performance.now(), skew: 0 };
    const maxX = (TABS.length - 1) * step;
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - d.startX;
      if (Math.abs(dx) > DRAG_THRESHOLD) d.moved = true;
      const now = performance.now();
      const vel = (ev.clientX - d.lastX) / Math.max(1, now - d.lastT);
      d.lastX = ev.clientX;
      d.lastT = now;
      d.skew = d.skew * 0.55 + Math.min(7, Math.max(-7, vel * 5)) * 0.45;
      const stretch = 1 + Math.min(1.5, Math.abs(dx) / step) * 0.13;
      setDrag({ x: Math.min(Math.max(d.baseX + dx, 0), maxX), stretch, skew: d.skew });
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      setPressed(false);
      const cur = dragRef.current;
      setDrag(null);
      if (d.moved && cur && step > 0) {
        suppressClickAt.current = Date.now();
        const target = Math.min(TABS.length - 1, Math.max(0, Math.round(cur.x / step)));
        if (TABS[target].key !== tabRef.current) setTab(TABS[target].key);
      }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  }

  function onTabClick(t: Tab) {
    if (Date.now() - suppressClickAt.current < 350) return;
    setTab(t);
  }

  return (
    <div className="min-h-full flex flex-col" data-testid="app-root" ref={rootRef}>
      <main className={`main-pan-y flex-1 w-full max-w-[560px] mx-auto px-4 pt-5 ${overlay ? 'pb-6' : 'pb-[calc(env(safe-area-inset-bottom)+124px)]'}`}>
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
        <nav
          className="fixed inset-x-0 z-40"
          style={{ bottom: 'calc(env(safe-area-inset-bottom) + 12px)' }}
          aria-label="主导航"
        >
          <div className="mx-auto max-w-[560px] px-4">
            <div
              ref={barRef}
              className="glass-nav relative flex gap-1 rounded-[999px] p-1.5"
              style={{ touchAction: 'none' }}
              onPointerDown={onNavPointerDown}
            >
              <div
                aria-hidden
                data-testid="nav-pill"
                className="nav-pill-3d pointer-events-none absolute bottom-1.5 left-1.5 top-1.5 rounded-[999px]"
                style={{
                  width: segW ? segW : undefined,
                  opacity: segW ? 1 : 0,
                  transform: `translateX(${pillX}px) scaleX(${dragging ? pillStretch : pressed ? 1.05 : 1}) scaleY(${dragging ? 1 - (pillStretch - 1) * 0.35 : pressed ? 1.03 : 1}) skewX(${pillSkew}deg)`,
                  filter: dragging || pressed ? 'brightness(1.08)' : undefined,
                  transition: dragging
                    ? 'none'
                    : pressed
                      ? 'transform 0.18s ease-out, filter 0.18s ease-out'
                      : 'transform 0.38s cubic-bezier(0.32, 0.72, 0.24, 1), filter 0.65s ease-out',
                }}
              >
                <span className="nav-pill-gloss" />
                <span className="nav-pill-caustic" />
              </div>
              {TABS.map((t) => {
                const active = tab === t.key;
                return (
                  <button
                    key={t.key}
                    data-testid={`tab-${t.key}`}
                    onClick={() => onTabClick(t.key)}
                    aria-current={active ? 'page' : undefined}
                    className={`relative z-10 flex min-h-[52px] flex-1 flex-col items-center justify-center gap-0.5 rounded-[999px] transition-colors text-[11.5px] ${active ? 'text-[#007aff] font-semibold' : 'text-[rgb(var(--c-ink))]/62'}`}
                  >
                    <span className="text-[19px] leading-none" aria-hidden>{t.icon}</span>
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </nav>
      )}
    </div>
  );
}
