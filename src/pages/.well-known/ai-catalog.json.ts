import { absoluteUrl, profile } from '../../data/agent-profile';

// Tells agents what this site has for them: https://agenticresourcediscovery.org/spec/
// The type of each entry says what it really is. None of them is an agent, a skill or an MCP server.
const publisher = new URL(profile.siteUrl).hostname;
const entry = (name: string, displayName: string, type: string, url: string, description: string, representativeQueries: string[]) => ({
  identifier: `urn:air:${publisher}:${name}`,
  displayName,
  type,
  url: absoluteUrl(url),
  description,
  representativeQueries,
});

export function GET() {
  const { name, links } = profile;
  const body = {
    specVersion: '1.0',
    host: { displayName: name, identifier: publisher, documentationUrl: absoluteUrl('/llms.txt') },
    entries: [
      entry('profile', `${name}, structured profile`, 'application/json', '/.well-known/agent-profile.json',
        `Experience, projects, open source work, skills, education, availability and contact details of ${name}, as JSON.`,
        [`Who is ${name}?`, `What has ${name} built?`, `Is ${name} available for work?`, `Which open source projects has ${name} contributed to?`]),
      entry('resume', `${name}, resume`, 'application/pdf', links.resume,
        `The current resume of ${name}, as a PDF.`,
        [`Get the resume of ${name}`, `Where has ${name} worked and studied?`]),
      entry('writing', `${name}, writing`, 'application/rss+xml', links.rss,
        `Every article and case study by ${name}, newest first, as an RSS feed.`,
        [`What has ${name} written about?`, `Latest posts by ${name}`]),
    ],
  };

  return new Response(JSON.stringify(body, null, 2) + '\n', {
    headers: { 'Content-Type': 'application/ai-catalog+json', 'Cache-Control': 'public, max-age=3600' },
  });
}
