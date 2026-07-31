export function Skeleton({ className = '' }) {
  return (
    <div className={`animate-pulse bg-muted rounded ${className}`} />
  )
}

export function ArticleSkeleton() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
      <div className="lg:flex lg:gap-6">
        <div className="lg:flex-1 min-w-0 space-y-4">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-8 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
          <div className="flex gap-3 mt-4">
            <Skeleton className="h-10 w-10 rounded-full" />
            <div className="space-y-2">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-3 w-24" />
            </div>
          </div>
          <div className="flex gap-4 mt-4">
            {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-8 w-20 rounded-lg" />)}
          </div>
          <div className="space-y-3 mt-6">
            {[1, 2, 3, 4, 5, 6].map(i => <Skeleton key={i} className="h-4 w-full" />)}
            <Skeleton className="h-4 w-2/3" />
          </div>
        </div>
        <div className="hidden lg:block lg:w-[300px] lg:shrink-0 space-y-4 mt-6 lg:mt-0">
          <Skeleton className="h-40 w-full rounded-xl" />
          <Skeleton className="h-32 w-full rounded-xl" />
        </div>
      </div>
    </div>
  )
}

export function CardSkeleton() {
  return (
    <div className="rounded-2xl p-5 bg-card border border-border space-y-3">
      <Skeleton className="h-4 w-3/4" />
      <Skeleton className="h-3 w-1/2" />
      <Skeleton className="h-3 w-full" />
      <Skeleton className="h-3 w-2/3" />
    </div>
  )
}

export function AuthorCardSkeleton() {
  return (
    <div className="rounded-2xl p-5 bg-card border border-border text-center space-y-3">
      <Skeleton className="w-16 h-16 rounded-full mx-auto" />
      <Skeleton className="h-4 w-24 mx-auto" />
      <Skeleton className="h-3 w-32 mx-auto" />
      <div className="flex justify-center gap-4">
        <Skeleton className="h-3 w-12" />
        <Skeleton className="h-3 w-12" />
      </div>
    </div>
  )
}

export function ListSkeleton({ count = 6, type = 'card' }) {
  const Component = type === 'author' ? AuthorCardSkeleton : CardSkeleton
  return (
    <div className={`grid gap-4 ${type === 'author' ? 'sm:grid-cols-2 lg:grid-cols-3' : 'sm:grid-cols-2 lg:grid-cols-3'}`}>
      {Array.from({ length: count }).map((_, i) => <Component key={i} />)}
    </div>
  )
}
