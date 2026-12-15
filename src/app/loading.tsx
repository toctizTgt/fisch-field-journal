export default function GlobalLoading() {
  return (
    <div
      className="mx-auto max-w-7xl px-4 py-8 sm:px-6"
      role="status"
      aria-label="Loading telemetry snapshot"
    >
      <div className="h-8 w-64 animate-pulse rounded-md bg-slate/15" />
      <div className="mt-3 h-4 w-96 max-w-full animate-pulse rounded bg-slate/10" />
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="h-28 animate-pulse rounded-xl border border-slate/15 bg-foam p-4"
          />
        ))}
      </div>
      <div className="mt-6 space-y-3">
        {[1, 2, 3, 4, 5].map((row) => (
          <div
            key={row}
            className="h-16 animate-pulse rounded-xl border border-slate/15 bg-foam"
          />
        ))}
      </div>
    </div>
  );
}
