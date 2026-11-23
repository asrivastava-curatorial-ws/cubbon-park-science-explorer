import { useEffect, useRef, useState } from 'preact/hooks';
import { effect } from '@preact/signals';
import type { ParamDef, ParamValue, SimDef, SimHost, SimInstance } from '../sims/engine';
import { readPalette } from '../sims/engine';
import { patchProgress, progress, reducedMotion, say, theme } from '../lib/store';
import { logEvent } from '../lib/research';
import { t } from '../lib/i18n';
import { Icon } from './Icon';

function initialValues(def: SimDef): Record<string, ParamValue> {
  const out: Record<string, ParamValue> = {};
  for (const p of def.params) if ('value' in p) out[p.key] = p.value;
  return out;
}

interface Props {
  def: SimDef;
  topicId: string;
  intro: string;
}

/**
 * Hosts one simulation: sizes the canvas, runs the frame loop only while the
 * canvas is on screen, forwards touch input, and renders the controls and the
 * list of things to find out from the simulation's own definition.
 */
export function SimStage({ def, topicId, intro }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const instanceRef = useRef<SimInstance | null>(null);
  const valuesRef = useRef<Record<string, ParamValue>>(initialValues(def));
  const [values, setValues] = useState(valuesRef.current);
  const [status, setStatus] = useState('');
  const [run, setRun] = useState(0);

  const earned = progress.value[topicId]?.discoveries ?? [];

  useEffect(() => {
    const wrap = wrapRef.current!;
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    valuesRef.current = initialValues(def);
    setValues(valuesRef.current);

    let w = 0;
    let h = 0;
    let dpr = 1;
    let palette = readPalette();
    let pendingStatus = '';
    let shownStatus = '';
    let statusAt = 0;
    let interactions = 0;
    const opened = Date.now();
    const have = new Set(progress.peek()[topicId]?.discoveries ?? []);

    const host: SimHost = {
      get w() {
        return w;
      },
      get h() {
        return h;
      },
      get palette() {
        return palette;
      },
      get reduced() {
        return reducedMotion.peek();
      },
      get<T extends ParamValue>(key: string) {
        return valuesRef.current[key] as T;
      },
      set(key, value) {
        if (valuesRef.current[key] === value) return;
        valuesRef.current = { ...valuesRef.current, [key]: value };
        setValues(valuesRef.current);
        instance.param?.(key, value);
      },
      discover(id) {
        if (have.has(id)) return;
        const found = def.discoveries.find((d) => d.id === id);
        if (!found) return;
        have.add(id);
        patchProgress(topicId, (p) => (p.discoveries.includes(id) ? p : { ...p, discoveries: [...p.discoveries, id] }));
        say(t('sim.discovered', { what: found.label }), 4200);
        logEvent('discover', { topic: topicId, sim: def.id, item: id });
      },
      readout(text) {
        pendingStatus = text;
      },
    };

    function size() {
      const width = wrap.clientWidth;
      if (!width) return;
      w = width;
      h = Math.round(Math.min(w * def.aspect, Math.max(240, window.innerHeight * 0.56)));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.height = `${h}px`;
    }
    size();

    const instance = def.create(host);
    instanceRef.current = instance;
    canvas.style.touchAction = def.touch ?? (instance.pointer ? 'none' : 'pan-y');

    let visible = true;
    let raf = 0;
    let last = 0;
    let started = 0;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (!started) started = last = now;
      if (!visible || document.hidden || !w) {
        last = now;
        return;
      }
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      instance.frame(ctx, dt, (now - started) / 1000);
      // The status line is throttled: screen readers and the layout should not churn every frame.
      if (pendingStatus !== shownStatus && now - statusAt > 350) {
        shownStatus = pendingStatus;
        statusAt = now;
        setStatus(shownStatus);
      }
    };
    raf = requestAnimationFrame(tick);

    const resizeObserver = new ResizeObserver(() => {
      size();
      instance.resize?.();
    });
    resizeObserver.observe(wrap);
    const viewObserver = new IntersectionObserver(([entry]) => {
      visible = !!entry?.isIntersecting;
    });
    viewObserver.observe(canvas);
    const stopThemeWatch = effect(() => {
      void theme.value;
      // CSS variables change with the theme attribute; read them on the next frame.
      requestAnimationFrame(() => {
        palette = readPalette();
        instance.resize?.();
      });
    });

    const point = (type: 'down' | 'move' | 'up') => (e: PointerEvent) => {
      if (!instance.pointer) return;
      const rect = canvas.getBoundingClientRect();
      if (type === 'down') {
        interactions++;
        try {
          canvas.setPointerCapture(e.pointerId);
        } catch {
          /* not all pointers can be captured */
        }
      }
      instance.pointer({ type, x: e.clientX - rect.left, y: e.clientY - rect.top, id: e.pointerId });
    };
    const down = point('down');
    const move = point('move');
    const up = point('up');
    const noMenu = (e: Event) => e.preventDefault();
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('contextmenu', noMenu);

    logEvent('sim_open', { topic: topicId, sim: def.id });

    return () => {
      cancelAnimationFrame(raf);
      resizeObserver.disconnect();
      viewObserver.disconnect();
      stopThemeWatch();
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
      canvas.removeEventListener('contextmenu', noMenu);
      instance.dispose?.();
      instanceRef.current = null;
      logEvent('sim_close', {
        topic: topicId,
        sim: def.id,
        seconds: Math.round((Date.now() - opened) / 1000),
        value: interactions,
      });
    };
  }, [def, topicId, run]);

  function change(key: string, value: ParamValue) {
    valuesRef.current = { ...valuesRef.current, [key]: value };
    setValues(valuesRef.current);
    instanceRef.current?.param?.(key, value);
  }

  const ranges = def.params.filter((p) => p.kind === 'range' || p.kind === 'choice');
  const buttons = def.params.filter((p) => p.kind !== 'range' && p.kind !== 'choice');
  const foundCount = def.discoveries.filter((d) => earned.includes(d.id)).length;

  return (
    <div class="sim">
      <div class="sim__stage" ref={wrapRef}>
        <canvas ref={canvasRef} class="sim__canvas" role="img" aria-label={t('sim.canvasLabel', { intro })} />
      </div>
      <p class="sim__status" role="status" aria-live="polite">
        {status}
      </p>

      <div class="sim__controls">
        {ranges.map((p) => (
          <Control key={`${run}-${p.key}`} def={p} value={values[p.key]} onChange={(v) => change(p.key, v)} />
        ))}
        {buttons.length > 0 && (
          <div class="sim__buttons">
            {buttons.map((p) => (
              <Control
                key={`${run}-${p.key}`}
                def={p}
                value={values[p.key]}
                onChange={(v) => change(p.key, v)}
                onAction={() => instanceRef.current?.action?.(p.key)}
                onHold={(isDown) => instanceRef.current?.hold?.(p.key, isDown)}
              />
            ))}
          </div>
        )}
      </div>

      <section class="finds" aria-labelledby={`finds-${def.id}`}>
        <div class="finds__head">
          <h3 id={`finds-${def.id}`}>{t('sim.discoveries')}</h3>
          <span class="finds__count">{t('sim.found', { a: foundCount, b: def.discoveries.length })}</span>
        </div>
        <ul class="finds__list">
          {def.discoveries.map((d) => {
            const got = earned.includes(d.id);
            return (
              <li key={d.id} class={got ? 'find find--got' : 'find'}>
                <span class="find__mark">{got ? <Icon name="check" size={18} /> : null}</span>
                <span>{got ? d.label : d.hint}</span>
              </li>
            );
          })}
        </ul>
        <div class="finds__foot">
          <button class="btn btn--quiet" onClick={() => setRun((n) => n + 1)}>
            <Icon name="refresh" size={18} />
            {t('sim.reset')}
          </button>
        </div>
        <p class="sim__model">{t('sim.model')}</p>
      </section>
    </div>
  );
}

interface ControlProps {
  def: ParamDef;
  value: ParamValue | undefined;
  onChange: (v: ParamValue) => void;
  onAction?: () => void;
  onHold?: (down: boolean) => void;
}

function Control({ def, value, onChange, onAction, onHold }: ControlProps) {
  if (def.kind === 'range') {
    const v = typeof value === 'number' ? value : def.value;
    const id = `ctl-${def.key}`;
    return (
      <div class="ctl ctl--range">
        <label for={id}>{def.label}</label>
        <output for={id}>{def.format ? def.format(v) : v}</output>
        <input
          id={id}
          type="range"
          min={def.min}
          max={def.max}
          step={def.step}
          value={v}
          aria-valuetext={def.format ? def.format(v) : String(v)}
          onInput={(e) => onChange(Number((e.currentTarget as HTMLInputElement).value))}
        />
      </div>
    );
  }
  if (def.kind === 'choice') {
    return (
      <fieldset class="ctl ctl--choice">
        <legend>{def.label}</legend>
        <div class="seg" style={`--seg-count:${def.options.length}`}>
          {def.options.map((o) => (
            <button
              key={o.value}
              type="button"
              class={value === o.value ? 'seg__item seg__item--on' : 'seg__item'}
              aria-pressed={value === o.value}
              onClick={() => onChange(o.value)}
            >
              {o.label}
            </button>
          ))}
        </div>
      </fieldset>
    );
  }
  if (def.kind === 'toggle') {
    const on = value === true;
    return (
      <button type="button" class={on ? 'switch switch--on' : 'switch'} role="switch" aria-checked={on} onClick={() => onChange(!on)}>
        <span class="switch__track" aria-hidden="true">
          <span class="switch__thumb" />
        </span>
        {def.label}
      </button>
    );
  }
  if (def.kind === 'hold') {
    const start = (e: Event) => {
      e.preventDefault();
      onHold?.(true);
    };
    const stop = () => onHold?.(false);
    const key = (isDown: boolean) => (e: KeyboardEvent) => {
      if (e.key !== ' ' && e.key !== 'Enter') return;
      e.preventDefault();
      if (!e.repeat) onHold?.(isDown);
    };
    return (
      <button
        type="button"
        class="btn btn--hold"
        onPointerDown={start}
        onPointerUp={stop}
        onPointerLeave={stop}
        onPointerCancel={stop}
        onKeyDown={key(true)}
        onKeyUp={key(false)}
        onContextMenu={(e) => e.preventDefault()}
      >
        {def.label}
      </button>
    );
  }
  return (
    <button type="button" class="btn btn--tool" onClick={onAction}>
      {def.label}
    </button>
  );
}
