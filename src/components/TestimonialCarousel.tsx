import useEmblaCarousel from 'embla-carousel-react';
import AutoScroll from 'embla-carousel-auto-scroll';

export type CarouselTestimonial = {
  id: string;
  quote: string;
  name: string;
  role: string;
  photo_url?: string | null;
  active: boolean;
  created_at: string;
};

export default function TestimonialCarousel({
  testimonials,
  direction = 'forward',
  onSelect,
}: {
  testimonials: CarouselTestimonial[];
  direction?: 'forward' | 'backward';
  onSelect: (t: CarouselTestimonial) => void;
}) {
  const [emblaRef] = useEmblaCarousel({ loop: true, dragFree: true }, [
    AutoScroll({ playOnInit: true, direction, speed: 1, stopOnInteraction: false, stopOnMouseEnter: true }),
  ]);

  return (
    <div className="overflow-hidden w-full cursor-grab active:cursor-grabbing" ref={emblaRef}>
      <div className="flex gap-6 px-6 py-2">
        {testimonials.map((item, i) => (
          <article
            key={`${direction}-${item.id}-${i}`}
            role="button"
            tabIndex={0}
            onClick={() => onSelect(item)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                onSelect(item);
              }
            }}
            className="max-md:snap-center smooth-card w-[280px] sm:w-[360px] shrink-0 border border-white/10 bg-white/[0.03] p-5 hover:border-electric/35 cursor-pointer ml-6 first:ml-0"
          >
            <div className="mb-4 flex items-center gap-3">
              <div className="h-10 w-10 shrink-0 overflow-hidden rounded-full border border-white/10 bg-black">
                <div className="flex h-full w-full items-center justify-center bg-electric/10 font-podium text-lg text-electric uppercase">
                  {item.name.charAt(0)}
                </div>
              </div>
              <div className="min-w-0 flex-1">
                <div className="font-inter text-sm font-semibold text-white truncate">{item.name}</div>
                <div className="font-inter text-[10px] uppercase tracking-widest text-electric truncate">{item.role}</div>
              </div>
            </div>
            <p className="font-inter text-sm leading-relaxed text-white/75 line-clamp-3">"{item.quote}"</p>
            {item.photo_url && (
              <div className="mt-4 overflow-hidden rounded-lg border border-white/10 bg-black aspect-[4/3] pointer-events-none">
                <img
                  src={item.photo_url}
                  alt={`${item.name} trading result`}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-contain hover:scale-105 transition duration-500 pointer-events-none"
                />
              </div>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}
