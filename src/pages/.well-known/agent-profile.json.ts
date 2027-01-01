import { absoluteUrl, evidenceOf, profile, type AgentProject } from '../../data/agent-profile';

const publish = (projects: readonly AgentProject[]) =>
  projects.map((project) => ({
    ...project,
    image: undefined,
    notes: undefined,
    evidence: evidenceOf(project),
    links: project.links?.map((link) => ({
      ...link,
      url: link.url.startsWith('/') ? absoluteUrl(link.url) : link.url,
    })),
  }));

export function GET() {
  const body = {
    schemaVersion: '1.0',
    canonicalUrl: absoluteUrl('/.well-known/agent-profile.json'),
    updatedFrom: 'curated career context, resume, and public site content',
    person: {
      name: profile.name,
      url: profile.siteUrl,
      headline: profile.headline,
      summary: profile.summary,
      email: profile.email,
      location: profile.location,
      languages: profile.languages,
      availability: profile.availability,
      education: profile.education,
      sameAs: [profile.links.github, profile.links.linkedin, profile.links.x],
    },
    focus: profile.focus,
    principles: profile.principles,
    skills: profile.skills,
    evidence: profile.proof,
    experience: profile.experience,
    projects: publish(profile.projects),
    openSource: publish(profile.openSource),
    resources: {
      llms: absoluteUrl('/llms.txt'),
      llmsFull: absoluteUrl('/llms-full.txt'),
      projects: absoluteUrl(profile.links.projects),
      writing: absoluteUrl(profile.links.writing),
      resume: absoluteUrl(profile.links.resume),
      rss: absoluteUrl(profile.links.rss),
    },
  };

  return new Response(JSON.stringify(body, null, 2) + '\n', {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}
