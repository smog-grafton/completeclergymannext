"use client";

export default function ErrorBoundary({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const diagnosticsEnabled = process.env.NEXT_PUBLIC_API_DIAGNOSTICS === "true";
  const apiError = error.name === "LaravelApiError" ? error as Error & { path?: string; status?: number | null; category?: string; requestId?: string } : null;

  return (
    <section className="page page--muted">
      <div className="content-width empty-state">
        <p className="eyebrow">A temporary interruption</p>
        <h1>We could not load that resource.</h1>
        <p>Please try again. The content service may be temporarily unavailable; no placeholder editorial data has been substituted.</p>
        {diagnosticsEnabled && apiError ? <p className="field-help" role="status">Diagnostic: {apiError.category ?? "unavailable"}{apiError.status ? ` (HTTP ${apiError.status})` : ""}{apiError.path ? ` for ${apiError.path}` : ""}{apiError.requestId ? ` · request ${apiError.requestId}` : ""}.</p> : null}
        <p style={{ marginTop: 26 }}><button className="button" type="button" onClick={reset}>Try again</button></p>
      </div>
    </section>
  );
}
