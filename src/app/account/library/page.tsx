import { PageIntro } from "@/components/page/PageIntro";
import { AccountCommerceList } from "@/components/page/AccountCommerceList";

export default function LibraryPage() {
  return <section className="page page--muted"><div className="content-width"><PageIntro eyebrow="Account" title="Your library" description="Pick up where you left off." /><AccountCommerceList kind="library" /></div></section>;
}
