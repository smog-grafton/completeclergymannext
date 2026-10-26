import Link from "next/link";
import type { HomepageSectionFailure } from "@/lib/homepageSections";

interface HomepageSectionStatusProps {
  title: string;
  href?: string;
  failure?: HomepageSectionFailure;
  empty?: boolean;
}

export function HomepageSectionStatus({ title, href, failure, empty = false }: HomepageSectionStatusProps) {
  const diagnosticsEnabled = process.env.NEXT_PUBLIC_API_DIAGNOSTICS === "true";
  const diagnostic = failure ? [
    failure.path ? `GET ${failure.path}` : null,
    failure.status ? `HTTP ${failure.status}` : null,
    failure.category,
    failure.requestId ? `request ${failure.requestId}` : null,
    failure.message ?? null,
  ].filter(Boolean).join(" · ") : null;

  return <div className="empty-state" role={failure ? "status" : undefined}>
    <h2>{empty ? `No ${title.toLowerCase()} at the moment` : `${title} are temporarily unavailable`}</h2>
    <p>{empty ? "Please check back soon for the next opportunity to gather." : "This section could not be loaded right now. The rest of the publication remains available."}</p>
    {href ? <Link className="text-link" href={href}>{empty ? "Explore all →" : "Try this section again →"}</Link> : null}
    {diagnosticsEnabled && diagnostic ? <p className="field-help" role="status">Diagnostic: {diagnostic}</p> : null}
  </div>;
}
