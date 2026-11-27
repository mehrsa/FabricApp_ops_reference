import type { ReactNode } from 'react';
import { Inbox, LoaderCircle, TriangleAlert } from 'lucide-react';

export function Feature({ children }: { children: ReactNode }) {
  return <span className="inline-flex max-w-full items-center gap-200 rounded-full border bg-background px-300 py-100 text-200 leading-200 font-medium text-muted-foreground">
    <span aria-hidden="true" className="accent-dot h-100 w-100 shrink-0 rounded-full" />{children}
  </span>;
}

export function Panel({ title, feature, children, accent = 'teal' }: { title: string; feature: string; children: ReactNode; accent?: 'teal' | 'blue' | 'amber' | 'violet' }) {
  return <section className="accent-scope accent-panel flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border bg-card shadow-panel" data-accent={accent}>
    <div className="flex flex-wrap items-center justify-between gap-300 border-b px-500 py-500 md:px-600">
      <h2 className="font-heading text-500 leading-500 font-semibold tracking-tight">{title}</h2><Feature>{feature}</Feature>
    </div><div className="flex-1 p-500 md:p-600">{children}</div>
  </section>;
}

export function Failure({ message }: { message: string }) {
  return <p role="alert" className="flex items-start gap-300 rounded-xl border border-destructive/30 bg-destructive/10 p-400 text-300 leading-400 text-destructive">
    <TriangleAlert aria-hidden="true" className="icon-size-300 shrink-0" />{message}
  </p>;
}

export function Loading({ children }: { children: ReactNode }) {
  return <div role="status" className="flex min-h-empty items-center justify-center gap-300 text-300 text-muted-foreground">
    <LoaderCircle aria-hidden="true" className="icon-size-300 animate-spin text-primary" />{children}
  </div>;
}

export function EmptyState({ title, children }: { title: string; children: ReactNode }) {
  return <div className="flex min-h-empty flex-col items-center justify-center gap-300 rounded-xl border border-dashed bg-background/60 p-500 text-center">
    <Inbox aria-hidden="true" className="icon-size-600 text-primary/70" />
    <p className="font-heading text-400 font-medium">{title}</p>
    <p className="max-w-md text-300 leading-400 text-muted-foreground">{children}</p>
  </div>;
}
