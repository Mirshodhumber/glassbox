export function Footer() {
  return (
    <footer className="border-t border-white/5">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-6 py-8 text-xs text-zinc-500 sm:flex-row sm:justify-between">
        <span>Glassbox — machine learning you can watch.</span>
        <span>Built with Next.js, FastAPI and NumPy · MIT licensed</span>
      </div>
    </footer>
  );
}
