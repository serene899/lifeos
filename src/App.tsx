import { useEffect, useLayoutEffect, useRef, useState } from 'react';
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

/**
 * v0.4.18：顶栏人物页对齐首页气质；底栏按阅迹重做（悬浮玻璃岛 + 3D 液态指示块，紫色主题）。
 * 手势约定保留：右滑去人物、左滑回首页（原生 touchmove 中途触发，二级页/输入区不触发）。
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

  // ---- 阅迹同款底栏：3D 液态玻璃滑动选择 ----
  const NAV_PAD = 6;
  const NAV_GAP = 4;
  const DRAG_THRESHOLD = 6;
  const barRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const [segW, setSegW] = useState(0);
  const [drag, setDragState] = useState<{ x: number; stretch: number; skew: number } | null>(null);
  const dragRef = useRef<{ x: number; stretch: number; skew: number } | null>(null);
  const [pressed, setPressed] = useState(false);
  const tabRef = useRef(tab);
  tabRef.current = tab;
  const overlayRef = useRef(overlay);
  overlayRef.current = overlay;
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
  }, [overlay]);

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

  function switchTab(t: Tab) {
    setTab(t);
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
      const stretch = 1 + Math.min(1.5, Math.abs(dx) / Math.max(step, 1)) * 0.13;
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
        if (TABS[target].key !== tabRef.current) switchTab(TABS[target].key);
      }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  }

  function onTabClick(t: Tab) {
    if (Date.now() - suppressClickAt.current < 350) return;
    switchTab(t);
  }

  // ---- 整页左右滑切 Tab（v0.4.10 原生监听 + v0.4.12 方向：右滑人物、左滑首页）----
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const SWIPE_PX = 48;
    const AXIS = 1.4;
    let startX = 0;
    let startY = 0;
    let armed = false;
    let fired = false;

    const isBlockedTarget = (t: EventTarget | null) => {
      if (!(t instanceof Element)) return false;
      return Boolean(t.closest('input, textarea, select, [contenteditable="true"], [data-no-swipe]'));
    };

    const onStart = (e: TouchEvent) => {
      if (overlayRef.current) return;
      if (e.touches.length !== 1) return;
      if (isBlockedTarget(e.target)) return;
      const t = e.touches[0]!;
      startX = t.clientX;
      startY = t.clientY;
      armed = true;
      fired = false;
    };
    const onMove = (e: TouchEvent) => {
      if (!armed || fired || overlayRef.current) return;
      if (e.touches.length !== 1) return;
      const t = e.touches[0]!;
      const dx = t.clientX - startX;
      const dy = t.clientY - startY;
      if (Math.abs(dx) < SWIPE_PX) return;
      if (Math.abs(dx) < Math.abs(dy) * AXIS) return;
      fired = true;
      // 右滑（dx>0）→ 人物；左滑（dx<0）→ 首页
      if (dx > 0 && tabRef.current !== 'people') switchTab('people');
      else if (dx < 0 && tabRef.current !== 'home') switchTab('home');
    };
    const onEnd = () => {
      armed = false;
      fired = false;
    };

    root.addEventListener('touchstart', onStart, { passive: true });
    root.addEventListener('touchmove', onMove, { passive: true });
    root.addEventListener('touchend', onEnd, { passive: true });
    root.addEventListener('touchcancel', onEnd, { passive: true });
    return () => {
      root.removeEventListener('touchstart', onStart);
      root.removeEventListener('touchmove', onMove);
      root.removeEventListener('touchend', onEnd);
      root.removeEventListener('touchcancel', onEnd);
    };
  }, []);

  return (
    <div className="min-h-full flex flex-col" data-testid="app-root" ref={rootRef}>
      <main
        className={`flex-1 w-full max-w-[560px] mx-auto px-4 ${isPush ? 'pt-2' : 'pt-3'}`}
        style={{ paddingBottom: isPush ? 'calc(env(safe-area-inset-bottom) + 24px)' : 'calc(env(safe-area-inset-bottom) + 118px)' }}
      >
        <div key={viewKey} className={isPush ? 'nav-push' : 'nav-fade screen-anim'}>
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
              data-testid="tab-bar"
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
                    className={`relative z-10 flex min-h-[52px] flex-1 flex-col items-center justify-center gap-0.5 rounded-[999px] transition-colors ${active ? 'text-[color:var(--accent)]' : 'text-[rgb(var(--c-ink)/0.55)]'}`}
                  >
                    <TabIcon tab={t.key} active={active} />
                    <span className={`text-[11.5px] ${active ? 'font-semibold' : ''}`}>{t.label}</span>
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
