import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';

export interface Slide { id: string; image: string; alt: string; caption?: ReactNode }

/**
 * Image carousel. Automatic movement can be paused, stops on hover and focus, and never starts
 * for people whose device asks for reduced motion. `fit="contain"` shows a whole flyer or poster
 * on a blurred copy of itself; `fit="cover"` fills the frame with a photograph.
 */
export function Carousel({ slides, label, fit = 'cover', interval = 6000 }: { slides: Slide[]; label: string; fit?: 'cover' | 'contain'; interval?: number }) {
  const [index, setIndex] = useState(0);
  const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const [playing, setPlaying] = useState(!reduced);
  const [held, setHeld] = useState(false);
  const root = useRef<HTMLElement>(null);
  const count = slides.length;
  const go = (i: number) => setIndex((i + count) % count);

  useEffect(() => {
    if (!playing || held || count < 2) return;
    const t = setInterval(() => setIndex((i) => (i + 1) % count), interval);
    return () => clearInterval(t);
  }, [playing, held, count, interval]);

  if (!count) return null;
  const at = Math.min(index, count - 1);
  return (
    <section ref={root} aria-roledescription="carousel" aria-label={label} className="group relative overflow-hidden rounded-3xl bg-(--ink) shadow-xl"
      onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}
      onKeyDown={(e) => { if (e.key === 'ArrowRight') go(at + 1); if (e.key === 'ArrowLeft') go(at - 1); }}>
      <div className="relative aspect-[4/3] sm:aspect-[16/9]" aria-live={playing && !held ? 'off' : 'polite'}>
        {slides.map((s, i) => (
          <figure key={s.id} role="group" aria-roledescription="slide" aria-label={`${i + 1} of ${count}`} aria-hidden={i !== at} inert={i !== at}
            className={`absolute inset-0 transition-opacity duration-700 motion-reduce:transition-none ${i === at ? 'opacity-100' : 'pointer-events-none opacity-0'}`}>
            {fit === 'contain' && <img src={s.image} alt="" aria-hidden className="absolute inset-0 size-full scale-110 object-cover opacity-60 blur-2xl" />}
            <img src={s.image} alt={s.alt} loading={i === 0 ? 'eager' : 'lazy'} className={`relative size-full ${fit === 'contain' ? 'object-contain' : 'object-cover'}`} />
            {s.caption && <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/35 to-transparent p-5 pb-12 text-white sm:p-8 sm:pb-14">{s.caption}</figcaption>}
          </figure>
        ))}
      </div>
      {count > 1 && (
        <>
          <button type="button" aria-label="Previous slide" onClick={() => go(at - 1)} className="absolute left-3 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-white/85 text-(--ink) shadow backdrop-blur hover:bg-white"><ChevronLeft aria-hidden /></button>
          <button type="button" aria-label="Next slide" onClick={() => go(at + 1)} className="absolute right-3 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-white/85 text-(--ink) shadow backdrop-blur hover:bg-white"><ChevronRight aria-hidden /></button>
          <div className="absolute inset-x-0 bottom-3 flex items-center justify-center gap-3">
            <button type="button" aria-label={playing ? 'Pause automatic slides' : 'Play automatic slides'} aria-pressed={!playing} onClick={() => setPlaying(!playing)} className="grid size-8 place-items-center rounded-full bg-white/85 text-(--ink)">{playing ? <Pause className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}</button>
            <div className="flex gap-2">{slides.map((s, i) => <button key={s.id} type="button" aria-label={`Show slide ${i + 1}`} aria-current={i === at} onClick={() => setIndex(i)} className={`h-2.5 rounded-full transition-all ${i === at ? 'w-7 bg-(--gold)' : 'w-2.5 bg-white/70 hover:bg-white'}`} />)}</div>
          </div>
        </>
      )}
    </section>
  );
}
