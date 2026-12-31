export default function Loading() {
  return (
    <div
      className="min-h-[70vh] bg-[#050505] px-5 pb-20 pt-28 sm:px-8"
      aria-busy="true"
      aria-label="Loading page content"
    >
      <div className="mx-auto max-w-[1280px] space-y-6">
        <div className="h-4 w-28 rounded-full bg-white/[0.08] motion-safe:animate-pulse" />
        <div className="h-12 w-full max-w-xl rounded-2xl bg-white/[0.07] motion-safe:animate-pulse" />
        <div className="grid gap-5 pt-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="liquid-glass h-44 rounded-[28px] p-6 motion-safe:animate-pulse"
            />
          ))}
        </div>
      </div>
    </div>
  );
}
