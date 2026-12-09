import React, {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  type Variants,
} from 'motion/react';
import { ArrowUpRight, ChevronUp } from 'lucide-react';
import type { WeeklyMovementBucket } from '../../lib/stockMath.ts';

export const E_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];
export const E_P4: [number, number, number, number] = [0.16, 1, 0.3, 1];
export const E_IN: [number, number, number, number] = [0.4, 0, 1, 1];
export const E_INOUT: [number, number, number, number] = [0.65, 0, 0.35, 1];

export const viewV: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06, delayChildren: 0.08 } },
  exit: { opacity: 0, y: 12, transition: { duration: 0.2, ease: E_IN } },
};

export const cardV: Variants = {
  hidden: { opacity: 0, y: 24, scale: 0.985 },
  show: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.65, ease: E_OUT } },
};

export const fileV: Variants = {
  hidden: { opacity: 0, y: 10 },
  show: { opacity: 1, y: 0, transition: { duration: 0.45, ease: E_OUT } },
};

export const rowV: Variants = {
  hidden: { opacity: 0, x: 14 },
  show: (i: number) => ({
    opacity: 1,
    x: 0,
    transition: { duration: 0.45, ease: E_OUT, delay: 0.15 + Math.min(i, 10) * 0.04 },
  }),
};

export function useCountUp(
  to: number,
  { duration = 1.1, delay = 0.2 }: { duration?: number; delay?: number } = {}
): number {
  const reduce = useReducedMotion();
  const [v, setV] = useState(reduce ? to : 0);
  const cur = useRef(reduce ? to : 0);
  const first = useRef(true);

  useEffect(() => {
    if (reduce) {
      cur.current = to;
      setV(to);
      return;
    }
    const c = animate(cur.current, to, {
      duration,
      delay: first.current ? delay : 0,
      ease: E_OUT,
      onUpdate: (x) => {
        cur.current = x;
        setV(x);
      },
    });
    first.current = false;
    return () => c.stop();
  }, [to, reduce, duration, delay]);

  return v;
}

export const CountUp: React.FC<{
  value: number;
  suffix?: string;
  formatter?: (n: number) => string;
}> = ({ value, suffix = '', formatter }) => {
  const v = useCountUp(value);
  const rounded = Math.round(v);
  return (
    <>
      {formatter ? formatter(rounded) : rounded}
      {suffix}
    </>
  );
};

export const RiseTitle: React.FC<{
  text: string;
  id?: string;
  className?: string;
}> = ({ text, id, className = '' }) => {
  const words = text.split(' ');
  let n = 0;
  return (
    <h1
      id={id}
      aria-label={text}
      className={`font-display text-[26px] sm:text-[32px] font-semibold leading-[1.12] tracking-[-0.03em] text-[var(--sf-fg)] ${className}`}
    >
      {words.map((w, wi) => (
        <span key={wi}>
          {wi > 0 ? ' ' : null}
          <span
            aria-hidden="true"
            className="-mb-[0.08em] inline-block overflow-hidden pb-[0.08em] align-top"
          >
            {[...w].map((c, ci) => {
              const i = n++;
              return (
                <motion.span
                  key={ci}
                  className="inline-block"
                  initial={{ y: '115%' }}
                  animate={{ y: '0%' }}
                  transition={{
                    duration: 0.72,
                    ease: E_P4,
                    delay: 0.03 + Math.min(i, 24) * 0.018,
                  }}
                >
                  {c}
                </motion.span>
              );
            })}
          </span>
        </span>
      ))}
    </h1>
  );
};

export const MagneticButton: React.FC<{
  children: ReactNode;
  className?: string;
  onClick?: () => void;
  type?: 'button' | 'submit';
  disabled?: boolean;
  label?: string;
}> = ({ children, className = '', onClick, type = 'button', disabled = false, label }) => {
  const reduce = useReducedMotion();
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const x = useSpring(mx, { stiffness: 260, damping: 26, mass: 0.6 });
  const y = useSpring(my, { stiffness: 260, damping: 26, mass: 0.6 });

  return (
    <motion.button
      type={type}
      disabled={disabled}
      aria-label={label}
      onClick={onClick}
      style={{ x, y }}
      onPointerMove={(e) => {
        if (reduce || disabled || e.pointerType !== 'mouse') return;
        const r = e.currentTarget.getBoundingClientRect();
        mx.set((e.clientX - r.left - r.width / 2) * 0.22);
        my.set((e.clientY - r.top - r.height / 2) * 0.25);
      }}
      onPointerLeave={() => {
        mx.set(0);
        my.set(0);
      }}
      className={`sf-focus inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-full px-5 text-sm font-medium transition-[background-color,box-shadow,color,opacity] duration-200 disabled:opacity-50 ${className}`}
    >
      {children}
    </motion.button>
  );
};

export const MotionCard: React.FC<{
  children: ReactNode;
  className?: string;
  area?: string;
  label?: string;
  lift?: boolean;
  as?: 'section' | 'article';
}> = ({ children, className = '', area, label, lift = false, as = 'section' }) => {
  const Comp = as === 'article' ? motion.article : motion.section;
  return (
    <Comp
      variants={cardV}
      aria-label={label}
      whileHover={lift ? { y: -4, transition: { duration: 0.35, ease: E_OUT } } : undefined}
      style={area ? { gridArea: area } : undefined}
      className={`relative min-w-0 rounded-[20px] bg-[var(--sf-card)] border border-[var(--sf-border)] p-[18px] shadow-[var(--sf-shadow)] sm:p-5 ${className}`}
    >
      {children}
    </Comp>
  );
};

export const StatCard: React.FC<{
  title: string;
  value: number;
  formatter?: (n: number) => string;
  note: string;
  badgeText?: string;
  hero?: boolean;
  alertTone?: 'normal' | 'warn' | 'danger' | 'ok';
  area?: string;
  onOpen: () => void;
}> = ({
  title,
  value,
  formatter,
  note,
  badgeText,
  hero = false,
  alertTone = 'normal',
  area,
  onOpen,
}) => {
  const valueToneClass = hero
    ? 'text-white'
    : alertTone === 'danger'
    ? 'text-[var(--sf-out)]'
    : alertTone === 'warn'
    ? 'text-[var(--sf-warn)]'
    : alertTone === 'ok'
    ? 'text-[var(--sf-ok)]'
    : 'text-[var(--sf-fg)]';

  return (
    <MotionCard
      as="article"
      area={area}
      lift
      className={`flex min-h-[152px] flex-col xl:min-h-[164px] ${
        hero ? 'sf-hero border-transparent' : ''
      }`}
    >
      <div className="flex items-start justify-between gap-2.5 relative z-[1]">
        <h2
          className={`text-[14px] font-medium tracking-[-0.015em] sm:text-[15.5px] ${
            hero ? 'text-white/95' : 'text-[var(--sf-fg)]'
          }`}
        >
          {title}
        </h2>
        <button
          type="button"
          onClick={onOpen}
          aria-label={`Ouvrir ${title}`}
          className={`sf-focus grid h-[32px] w-[32px] flex-none place-items-center rounded-full transition-[transform,background-color,color] duration-300 ease-out hover:rotate-45 sm:h-[36px] sm:w-[36px] ${
            hero
              ? 'bg-white text-[#172B4D] hover:bg-[#EBF1FC]'
              : 'shadow-[inset_0_0_0_1.5px_var(--sf-border)] text-[var(--sf-fg)] hover:bg-[var(--sf-950)] hover:text-white'
          }`}
        >
          <ArrowUpRight className="h-4 w-4" />
        </button>
      </div>

      <p
        className={`relative z-[1] mb-2 mt-auto pt-3 font-display text-[30px] sm:text-[36px] font-bold leading-none tracking-[-0.03em] tabular-nums truncate ${valueToneClass}`}
      >
        <CountUp value={value} formatter={formatter} />
      </p>

      <p
        className={`relative z-[1] flex items-center gap-2 text-[12px] ${
          hero ? 'text-[#C7DAFA]' : 'text-[var(--sf-fg-muted)]'
        }`}
      >
        {badgeText ? (
          <span className="inline-flex items-center gap-0.5 rounded-[5px] px-1.5 py-0.5 text-[10.5px] font-medium leading-none shadow-[inset_0_0_0_1px_currentColor] whitespace-nowrap">
            {badgeText}
            <ChevronUp className="h-2.5 w-2.5" strokeWidth={2.5} />
          </span>
        ) : null}
        <span className="truncate">{note}</span>
      </p>
    </MotionCard>
  );
};

export const WeeklyActivityBars: React.FC<{
  buckets: WeeklyMovementBucket[];
  area?: string;
  onOpenHistory?: () => void;
}> = ({ buckets, area, onOpenHistory }) => {
  const cardRef = useRef<HTMLElement | null>(null);
  const barRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const tipRef = useRef<HTMLDivElement | null>(null);
  const defaultIdx = Math.max(
    0,
    buckets.reduce((best, b, i) => (b.totalOperations >= (buckets[best]?.totalOperations ?? 0) ? i : best), buckets.length - 1)
  );
  const [sel, setSel] = useState(defaultIdx);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [ready, setReady] = useState(false);
  const id = useId();

  useEffect(() => {
    setSel(defaultIdx);
  }, [defaultIdx]);

  useLayoutEffect(() => {
    const place = () => {
      const c = cardRef.current;
      const b = barRefs.current[sel];
      const t = tipRef.current;
      if (!c || !b || !t) return;
      const cr = c.getBoundingClientRect();
      const br = b.getBoundingClientRect();
      const rawX = br.left + br.width / 2 - cr.left - t.offsetWidth / 2;
      const clampedX = Math.max(10, Math.min(rawX, cr.width - t.offsetWidth - 10));
      setPos({
        x: clampedX,
        y: br.top - cr.top - t.offsetHeight - 12,
      });
    };
    place();
    const c = cardRef.current;
    if (!c) return;
    const ro = new ResizeObserver(place);
    ro.observe(c);
    return () => ro.disconnect();
  }, [sel, ready, buckets]);

  useEffect(() => {
    const t = window.setTimeout(() => setReady(true), 600);
    return () => window.clearTimeout(t);
  }, []);

  const current = buckets[sel] ?? buckets[buckets.length - 1];
  const totalWeekOps = buckets.reduce((sum, b) => sum + b.totalOperations, 0);

  return (
    <motion.section
      ref={(el: HTMLElement | null) => {
        cardRef.current = el;
      }}
      variants={cardV}
      style={area ? { gridArea: area } : undefined}
      aria-labelledby={`${id}-h`}
      className="relative flex min-w-0 flex-col rounded-[20px] bg-[var(--sf-card)] border border-[var(--sf-border)] p-[18px] shadow-[var(--sf-shadow)] sm:p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2
            id={`${id}-h`}
            className="font-display text-[17px] font-semibold tracking-[-0.02em] text-[var(--sf-fg)]"
          >
            Activité des 7 derniers jours
          </h2>
          <p className="text-xs text-[var(--sf-fg-muted)] mt-0.5 tabular-nums">
            {totalWeekOps} opération{totalWeekOps > 1 ? 's' : ''} enregistrée
            {totalWeekOps > 1 ? 's' : ''}
          </p>
        </div>
        {onOpenHistory && (
          <button
            type="button"
            onClick={onOpenHistory}
            className="sf-chip sf-focus inline-flex h-8 flex-none items-center gap-1 whitespace-nowrap rounded-full px-3 text-xs font-medium text-[var(--sf-fg)] transition-colors"
          >
            Historique
          </button>
        )}
      </div>

      <ol className="mt-7 grid min-h-[168px] flex-1 grid-cols-7 gap-2 sm:gap-3">
        {buckets.map((bar, i) => (
          <li key={bar.dateKey} className="grid min-w-0 grid-rows-[1fr_auto] gap-2.5">
            <button
              ref={(el) => {
                barRefs.current[i] = el;
              }}
              type="button"
              aria-label={`${bar.dayFull}, ${bar.totalOperations} opérations`}
              aria-pressed={sel === i}
              onPointerEnter={() => setSel(i)}
              onFocus={() => setSel(i)}
              onClick={() => setSel(i)}
              style={{ height: `${bar.heightPct}%` }}
              className="sf-focus relative min-h-9 w-full self-end overflow-hidden rounded-full [-webkit-tap-highlight-color:transparent]"
            >
              <motion.span
                initial={{ y: '101%' }}
                animate={{ y: '0%' }}
                transition={{ duration: 0.85, ease: E_P4, delay: 0.25 + i * 0.055 }}
                className={`absolute inset-0 rounded-[inherit] transition-[filter] hover:brightness-110 ${
                  bar.shade === 'empty'
                    ? 'sf-hatch'
                    : bar.shade === 'light'
                    ? 'bg-[var(--sf-400)]'
                    : bar.shade === 'mid'
                    ? 'bg-[var(--sf-700)]'
                    : 'bg-[var(--sf-950)] dark:bg-[#6090EA]'
                }`}
              />
            </button>
            <span
              aria-hidden="true"
              className={`text-center text-xs sm:text-sm ${
                sel === i ? 'font-semibold text-[var(--sf-fg)]' : 'text-[var(--sf-faint)]'
              }`}
            >
              {bar.dayInitial}
            </span>
          </li>
        ))}
      </ol>

      {current && (
        <motion.div
          ref={tipRef}
          aria-hidden="true"
          initial={{ opacity: 0, scale: 0.85 }}
          animate={{ x: pos.x, y: pos.y, opacity: ready ? 1 : 0, scale: ready ? 1 : 0.85 }}
          transition={{
            x: { duration: 0.35, ease: E_OUT },
            y: { duration: 0.35, ease: E_OUT },
            opacity: { duration: 0.25 },
            scale: { type: 'spring', bounce: 0, duration: 0.4 },
          }}
          className="sf-stem pointer-events-none absolute left-0 top-0 z-[2] whitespace-nowrap rounded-[8px] bg-[var(--sf-card)] px-2.5 py-1 text-[11px] font-semibold text-[var(--sf-fg)] shadow-[0_0_0_1px_var(--sf-border),0_6px_16px_-8px_rgb(23_43_77/0.35)]"
        >
          {current.dayFull} · {current.totalOperations} op.
        </motion.div>
      )}
    </motion.section>
  );
};

export const StockHealthGauge: React.FC<{
  healthyCount: number;
  lowCount: number;
  outCount: number;
}> = ({ healthyCount, lowCount, outCount }) => {
  const raw = useId();
  const pid = `sf-hatch-${raw.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const total = healthyCount + lowCount + outCount;
  const share = (val: number) => (total ? (val / total) * 100 : 0);
  const healthyPct = Math.round(share(healthyCount));
  const animatedPct = useCountUp(healthyPct, { duration: 1.15, delay: 0.25 });

  let at = 0;
  const segs = (
    [
      { k: 'healthy', val: healthyCount, stroke: 'var(--sf-700)' },
      { k: 'low', val: lowCount, stroke: '#E89A35' },
      { k: 'out', val: outCount, stroke: `url(#${pid})` },
    ] as const
  ).map((s) => {
    const len = share(s.val);
    const out = { ...s, len, off: -at };
    at += len;
    return out;
  });

  const D = 'M32 120a98 98 0 0 1 196 0';

  return (
    <div className="relative mx-auto mt-2 grid w-full max-w-[270px] flex-1 place-items-end">
      <svg viewBox="0 0 260 142" className="h-auto w-full overflow-visible" aria-hidden="true">
        <defs>
          <pattern id={pid} patternUnits="userSpaceOnUse" width="8" height="8">
            <rect width="8" height="8" style={{ fill: 'var(--sf-card)' }} />
            <path d="M-2 2l4-4M0 8l8-8M6 10l4-4" style={{ stroke: '#D94A4A', strokeWidth: 2 }} />
          </pattern>
        </defs>
        <path
          d={D}
          pathLength={100}
          fill="none"
          strokeWidth={42}
          strokeLinecap="round"
          style={{ stroke: 'var(--sf-muted)' }}
        />
        {[...segs].reverse().map((s, i) => (
          <motion.path
            key={s.k}
            d={D}
            pathLength={100}
            fill="none"
            strokeWidth={42}
            strokeLinecap="round"
            style={{ stroke: s.stroke }}
            initial={{ strokeDasharray: '0 100', strokeDashoffset: 0, opacity: 0 }}
            animate={{
              strokeDasharray: `${s.len} 100`,
              strokeDashoffset: s.off,
              opacity: s.len < 0.5 ? 0 : 1,
            }}
            transition={{ duration: 1.15, ease: E_INOUT, delay: 0.25 + (2 - i) * 0.08 }}
          />
        ))}
      </svg>
      <p className="absolute inset-x-0 bottom-0 grid justify-items-center">
        <span className="font-display text-[38px] font-bold leading-none tracking-[-0.04em] text-[var(--sf-fg)] tabular-nums xl:text-[42px]">
          {Math.round(animatedPct)}%
        </span>
        <span className="mt-1 text-[12px] text-[var(--sf-fg-muted)]">Disponibles</span>
      </p>
    </div>
  );
};

export function SegmentedTabs<T extends string>({
  options,
  value,
  onChange,
  label,
  id,
}: {
  options: { id: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  id: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="sf-noscroll relative inline-flex max-w-full gap-0.5 overflow-x-auto rounded-full bg-[var(--sf-card)] border border-[var(--sf-border)] p-[4px] shadow-[var(--sf-shadow)]"
    >
      {options.map((o) => {
        const on = o.id === value;
        return (
          <button
            key={o.id}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.id)}
            className={`sf-focus-in relative h-9 flex-none whitespace-nowrap rounded-full px-4 text-xs font-medium transition-colors duration-200 ${
              on
                ? 'text-white'
                : 'text-[var(--sf-fg-muted)] hover:text-[var(--sf-fg)]'
            }`}
          >
            {on ? (
              <motion.span
                layoutId={`${id}-pill`}
                className="sf-primary absolute inset-0 rounded-full"
                transition={{ type: 'spring', bounce: 0, duration: 0.42 }}
              />
            ) : null}
            <span className="relative">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}
