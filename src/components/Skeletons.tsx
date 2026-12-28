export function PosterCardSkeleton({ fluid = false }: { fluid?: boolean }) {
  return (
    <div className={fluid ? 'w-full' : 'w-[200px] shrink-0 sm:w-[238px] lg:w-[264px]'}>
      <div className="skeleton aspect-[2/3] w-full rounded-[8px]" />
      <div className="skeleton mt-4 h-5 w-4/5" />
      <div className="skeleton mt-2.5 h-3.5 w-1/2" />
    </div>
  );
}

export function FilmRowSkeleton({ titleWidth = 'w-64' }: { titleWidth?: string }) {
  return (
    <div className="py-14">
      <div className="mb-8 flex items-end justify-between border-b border-[#DED3C6] pb-5">
        <div className="space-y-2.5">
          <div className="skeleton h-3 w-28" />
          <div className={`skeleton h-9 ${titleWidth}`} />
        </div>
        <div className="skeleton h-4 w-20" />
      </div>
      <div className="flex gap-6 overflow-hidden">
        {Array.from({ length: 5 }).map((_, i) => (
          <PosterCardSkeleton key={i} />
        ))}
      </div>
    </div>
  );
}

export function HeroSkeleton() {
  return (
    <div className="border-b border-[#DED3C6] bg-[#F5F0E8]">
      <div className="mx-auto grid max-w-[1440px] gap-12 px-5 py-16 sm:px-8 lg:grid-cols-12 lg:items-center lg:px-10 lg:py-24">
        <div className="space-y-6 lg:col-span-5">
          <div className="skeleton h-6 w-40 rounded-full" />
          <div className="skeleton h-16 w-full" />
          <div className="skeleton h-14 w-3/4" />
          <div className="skeleton h-5 w-5/6" />
          <div className="skeleton h-5 w-2/3" />
          <div className="flex gap-3 pt-3">
            <div className="skeleton h-13 w-40 rounded-md" />
            <div className="skeleton h-13 w-40 rounded-md" />
          </div>
        </div>
        <div className="lg:col-span-7">
          <div className="skeleton aspect-[16/10] w-full rounded-[10px]" />
        </div>
      </div>
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-8">
      <div className="grid grid-cols-2 gap-5 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="cv-card p-6">
            <div className="skeleton h-3.5 w-28" />
            <div className="skeleton mt-4 h-10 w-24" />
            <div className="skeleton mt-3 h-3 w-32" />
          </div>
        ))}
      </div>
      <div className="cv-card p-7">
        <div className="skeleton h-6 w-48" />
        <div className="skeleton mt-6 h-60 w-full" />
      </div>
    </div>
  );
}
