export function Marca({ claro = false }: { claro?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2 font-semibold tracking-tight">
      <svg viewBox="0 0 32 32" className="h-7 w-7" aria-hidden>
        <circle cx="16" cy="16" r="7" fill="var(--color-lume-400)" />
        {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
          <rect key={a} x="15" y="2" width="2" height="5" rx="1" fill="var(--color-lume-400)" transform={`rotate(${a} 16 16)`} />
        ))}
      </svg>
      <span className={claro ? "text-white" : "text-forte-900"}>
        Lume <span className={claro ? "text-lume-400" : "text-forte-600"}>Forte</span>
      </span>
    </span>
  );
}
