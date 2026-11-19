import type { ReactNode } from 'react';

export function Feature({ children }: { children: ReactNode }) {
  return <span className="inline-flex rounded-full border border-primary/25 bg-primary/10 px-300 py-100 text-200 font-medium text-primary">{children}</span>;
}

export function Panel({ title, feature, children }: { title: string; feature: string; children: ReactNode }) {
  return <section className="rounded-2xl border bg-card p-600">
    <div className="mb-500 flex flex-wrap items-center justify-between gap-300">
      <h2 className="font-heading text-500 font-semibold">{title}</h2><Feature>{feature}</Feature>
    </div>{children}
  </section>;
}

export function Failure({ message }: { message: string }) {
  return <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-400 text-300 text-destructive">{message}</p>;
}
