'use client';

import { useEffect, useRef, useState, type ComponentType } from 'react';
import Link from 'next/link';
import '@ishibashi0112/spreadsheet-grid/style.base.css';
import './gallery.css';
import { pick, withLang, type Lang } from '@/lib/i18n';
import { FUN_SAMPLES, WORK_SAMPLES, type FunSample, type WorkSample } from './samples';
import type { SampleProps } from './types';

// 画面に近づいたら true になる(一度なったら戻らない)。見本の部品を読むのも描くのもそれから
function useNear() {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        setNear(true);
        observer.disconnect();
      },
      { rootMargin: '500px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, near] as const;
}

// 表の置き場。見た目を外したときは作り直す(列の幅などを初めからにするため)
function Stage({ Comp, bare, lang, className }: { Comp: ComponentType<SampleProps>; bare: boolean; lang: Lang; className: string }) {
  const [ref, near] = useNear();
  return (
    <div ref={ref} className={`show-stage ${className}`} data-bare={bare || undefined}>
      {near ? <Comp key={String(bare)} bare={bare} lang={lang} /> : null}
    </div>
  );
}

function CssSource({ id, lang }: { id: string; lang: Lang }) {
  const [css, setCss] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const abort = new AbortController();
    fetch(`/api/samples-css/${id}.css`, { signal: abort.signal })
      .then((res) => (res.ok ? res.text() : Promise.reject(new Error(String(res.status)))))
      .then(setCss)
      .catch(() => {
        if (!abort.signal.aborted) setFailed(true);
      });
    return () => abort.abort();
  }, [id]);
  if (failed) {
    return <p role="alert">{pick(lang, 'CSS を読み込めませんでした。閉じてから、もう一度開いてください。', 'The CSS could not be loaded. Close it and open it again.')}</p>;
  }
  return <pre className="show-code" tabIndex={0}><code>{css ?? pick(lang, '読み込んでいます…', 'Loading…')}</code></pre>;
}

function useSampleView(lang: Lang) {
  const [bare, setBare] = useState(false);
  const [open, setOpen] = useState(false);
  const buttons = (
    <div className="show-actions">
      <button type="button" onClick={() => setBare(!bare)}>
        {bare ? pick(lang, '見た目を着せる', 'Put the design back') : pick(lang, '見た目を外す', 'Take the design off')}
      </button>
      <button type="button" className="show-ghost" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? pick(lang, 'CSS を閉じる', 'Hide the CSS') : pick(lang, 'CSS を見る', 'Show the CSS')}
      </button>
    </div>
  );
  return { bare, open, buttons };
}

function WorkSection({ sample, lang }: { sample: WorkSample; lang: Lang }) {
  const { bare, open, buttons } = useSampleView(lang);
  return (
    <section className="show-desk" id={sample.id} aria-labelledby={`${sample.id}-title`}>
      <header>
        <div>
          <h2 id={`${sample.id}-title`}>{sample.name[lang]}</h2>
          <p>{sample.ask[lang]}</p>
        </div>
        <ul>{sample.why[lang].map((why) => <li key={why}>{why}</li>)}</ul>
      </header>
      <Stage Comp={sample.Comp} bare={bare} lang={lang} className="show-mat" />
      <div className="show-foot">
        <p>{sample.tryIt[lang]}</p>
        {buttons}
      </div>
      {open ? <CssSource id={sample.id} lang={lang} /> : null}
    </section>
  );
}

export function WorkGallery({ lang }: { lang: Lang }) {
  return (
    <div className="show-work">
      <header className="show-head">
        <h1>{pick(lang, '仕事で使う表', 'Tables for work')}</h1>
        <p>
          {pick(
            lang,
            '迷わず読めて、すぐ手を打てるように作った業務画面の表です。どれも本物の SpreadsheetGrid なので、打つ、貼る、並べ替えるがそのままできます。',
            'Business tables made to be read quickly and acted on. Each one is a live SpreadsheetGrid, so you can type, paste and sort right here.',
          )}
        </p>
        <nav aria-label={pick(lang, '見本へ移る', 'Jump to a sample')}>
          {WORK_SAMPLES.map((sample) => (
            <a key={sample.id} href={`#${sample.id}`}>
              <b>{sample.name[lang]}</b>
              {sample.ask[lang]}
            </a>
          ))}
        </nav>
      </header>
      {WORK_SAMPLES.map((sample) => <WorkSection key={sample.id} sample={sample} lang={lang} />)}
      <Link className="show-next" href={withLang(lang, '/samples/fun')}>
        <b>{pick(lang, '遊びの表も 15 あります', 'There are 15 playful tables too')}</b>
        {pick(lang, '元素周期表、リバーシ、刺しゅうの図案など、役に立つかはわからない表です。', 'A periodic table, reversi, cross-stitch and more. We make no promises about usefulness.')}
      </Link>
    </div>
  );
}

function FunSection({ sample, lang }: { sample: FunSample; lang: Lang }) {
  const { bare, open, buttons } = useSampleView(lang);
  return (
    <section className="show-room" id={sample.id} aria-labelledby={`${sample.id}-title`} style={bare ? undefined : sample.room}>
      <header>
        <h2 id={`${sample.id}-title`}>{sample.name[lang]}</h2>
        <p>
          <b>{sample.line[lang]}</b>
          {sample.tryIt[lang]}
        </p>
        {buttons}
      </header>
      <Stage Comp={sample.Comp} bare={bare} lang={lang} className="show-table" />
      {open ? <CssSource id={sample.id} lang={lang} /> : null}
    </section>
  );
}

export function FunGallery({ lang }: { lang: Lang }) {
  return (
    <div className="show-fun">
      <header className="show-fun-head">
        <h1>{lang === 'ja' ? <>こんなことも<wbr />できます。</> : 'You can do this, too.'}</h1>
        <p>
          {pick(
            lang,
            '役に立つかは、わかりません。でもぜんぶ本物の SpreadsheetGrid です。見ているだけでなく、押したり打ったりしてみてください。',
            'Useful? Hard to say. But every one of these is a real SpreadsheetGrid, so click them and type in them. Most of the text inside the tables is Japanese.',
          )}
        </p>
        <Link href={withLang(lang, '/samples')}>{pick(lang, '仕事で使う表の見本はこちら', 'See the tables for work')}</Link>
      </header>
      <nav className="show-doors" aria-label={pick(lang, '見本へ移る', 'Jump to a sample')}>
        {FUN_SAMPLES.map((sample) => <a key={sample.id} href={`#${sample.id}`} style={sample.room}>{sample.name[lang]}</a>)}
      </nav>
      {FUN_SAMPLES.map((sample) => <FunSection key={sample.id} sample={sample} lang={lang} />)}
    </div>
  );
}