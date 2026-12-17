import type { Metadata } from "next";
import Image from "@/components/media/EditorialImage";
import { notFound } from "next/navigation";
import { SectionSubnav } from "@/components/layout";
import { SubmissionForm } from "@/components/page/SubmissionForm";
import { PageIntro } from "@/components/page/PageIntro";
import { RichText } from "@/components/page/RichText";
import { contentRepository } from "@/lib/data";
import { LaravelApiError } from "@/lib/laravelContentRepository";
import { contentMetadata } from "@/lib/siteMetadata";

export async function generateMetadata({ params }: { params: Promise<{ section: string }> }): Promise<Metadata> {
  return contentMetadata("pages", (await params).section, "About");
}

export default async function AboutSectionPage({ params }: { params: Promise<{ section: string }> }) {
  const section = (await params).section;
  let page;
  try {
    page = await contentRepository.getAboutPage(section);
  } catch (error) {
    if (error instanceof LaravelApiError && error.category === "not-found") notFound();
    throw error;
  }
  if (!page || section === "overview") notFound();
  const team = section === "team" ? await contentRepository.getTeamMembers() : [];

  return <>
    <SectionSubnav label="About navigation" items={page.sectionSubnav ?? []} sticky />
    <section className="page"><div className="content-width">
      <PageIntro eyebrow={page.eyebrow} title={page.title} description={page.description} />
      <div className="reading-width" style={{ marginLeft: 0 }}><RichText blocks={page.body} html={page.bodyHtml} /></div>
      {section === "team" ? <section style={{ marginTop: 64 }}><div className="grid-3">{team.map((member) => <article key={member.id}><Image src={member.photo?.url ?? "/images/logos/logo-cleryman.png"} alt={member.photo?.alt ?? ""} width={member.photo?.width ?? 1774} height={member.photo?.height ?? 887} sizes="(max-width: 767px) 100vw, 33vw" style={{ width: "100%", height: 330, objectFit: "cover", display: "block" }} /><div style={{ paddingTop: 16 }}><p className="eyebrow">{member.role} · {member.location}</p><h2 style={{ margin: "0 0 8px", fontFamily: "var(--heading-font)", fontSize: "1.85rem", fontWeight: 500 }}>{member.name}</h2><p style={{ margin: 0, color: "var(--muted)" }}>{member.shortBio}</p></div></article>)}</div></section> : null}
      {section === "partner" ? <section className="surface-panel" style={{ marginTop: 62 }}><p className="eyebrow">Start a conversation</p><SubmissionForm apiPath="/partner-applications" submitLabel="Send partnership enquiry" successMessage="Thank you. Your partnership enquiry has been sent for review." fields={[{ name: "contact_name", label: "Name", required: true }, { name: "organization_name", label: "Organisation", required: true }, { name: "email", label: "Email address", type: "email", required: true }, { name: "phone", label: "Phone", type: "tel" }, { name: "website_url", label: "Website", placeholder: "https://" }, { name: "message", label: "Message", type: "textarea", required: true, fullWidth: true }]} /></section> : null}
    </div></section>
  </>;
}
