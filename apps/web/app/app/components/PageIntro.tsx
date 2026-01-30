"use client";

export default function PageIntro({
  title,
  description,
  children,
}: {
  title?: string;
  description: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="mb-6 rounded-xl border border-slate-800 bg-slate-900/40 px-4 py-3">
      {title && <h2 className="text-sm font-semibold text-slate-200">{title}</h2>}
      <p className="mt-1 text-sm text-slate-400">{description}</p>
      {children && <div className="mt-3">{children}</div>}
    </div>
  );
}
