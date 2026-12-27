import { getCollection, type CollectionEntry } from 'astro:content';
import { absoluteUrl, evidenceOf, profile, type AgentProject } from '../data/agent-profile';

const postUrl = (post: CollectionEntry<'posts'>) => absoluteUrl(`/posts/${post.id}`);
const resolveLink = (url: string) => (url.startsWith('/') ? absoluteUrl(url) : url);

export async function GET() {
  const posts = (await getCollection('posts')).sort(
    (a, b) => b.data.date.valueOf() - a.data.date.valueOf(),
  );

  const experienceSections = profile.experience
    .map(
      (item) => `### ${item.role}, ${item.organization}

- Location: ${item.location}
- Dates: ${item.dates}
- Technologies: ${item.technologies.join(', ')}

${item.summary}

${item.highlights.map((highlight) => `- ${highlight}`).join('\n')}`,
    )
    .join('\n\n');

  const describe = (projects: readonly AgentProject[]) => projects
    .map((project) => {
      const links = project.links
        ?.map((link) => `[${link.label}](${resolveLink(link.url)})`)
        .join(' | ');
      const metadata = [
        project.context ? `- Context: ${project.context}` : null,
        project.technologies ? `- Technologies: ${project.technologies.join(', ')}` : null,
        `- Visibility: ${project.visibility === 'private' ? 'Private project' : 'Public work'}`,
        links ? `- Links: ${links}` : null,
      ]
        .filter(Boolean)
        .join('\n');

      return `### ${project.name}\n\n${project.description}\n\n${metadata}\n\n${evidenceOf(project)
        .map((evidence) => `- ${evidence}`)
        .join('\n')}`;
    })
    .join('\n\n');

  const education = profile.education
    .map(
      (item) =>
        `- ${item.degree}, ${item.school}, ${item.dates}${'detail' in item ? `, ${item.detail}` : ''}`,
    )
    .join('\n');

  const skills = Object.entries(profile.skills)
    .map(([category, items]) => `- ${category}: ${items.join(', ')}`)
    .join('\n');

  const writing = posts
    .map((post) => {
      const date = post.data.date.toISOString().slice(0, 10);
      const description = post.data.description ? ` - ${post.data.description}` : '';
      return `- ${date}: [${post.data.title}](${postUrl(post)})${description}`;
    })
    .join('\n');

  const body = `# ${profile.name}: full agent context

> ${profile.headline}

## Profile

${profile.summary}

- Location: ${profile.location}
- Languages: ${profile.languages.join(', ')}
- Availability: ${profile.availability}

## What he works on

${profile.focus.map((item) => `- ${item}`).join('\n')}

## Engineering approach

${profile.principles.map((item) => `- ${item}`).join('\n')}

## Experience

${experienceSections}

## Selected projects

${describe(profile.projects)}

## Open-source work

${describe(profile.openSource)}

## Education

${education}

## Skills

${skills}

## Writing and case studies

${writing}

## Canonical links

- Website: ${profile.siteUrl}
- Projects: ${absoluteUrl(profile.links.projects)}
- Writing archive: ${absoluteUrl(profile.links.writing)}
- RSS: ${absoluteUrl(profile.links.rss)}
- Resume: ${absoluteUrl(profile.links.resume)}
- GitHub: ${profile.links.github}
- LinkedIn: ${profile.links.linkedin}
- X: ${profile.links.x}

## Contact

Use ${profile.email} for work inquiries.
`;

  return new Response(body, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}
