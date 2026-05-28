// Google A2A Protocol v1.2 — Well-known Agent Card endpoint
// https://github.com/a2aproject/A2A

export const runtime = 'nodejs';
export const dynamic = 'force-static';

export function GET(req: Request) {
  const host = new URL(req.url).origin;

  const card = {
    protocolVersion: '1.2',
    name: 'Firefly Organization Agent Mesh',
    description:
      'A mesh of human-paired AI agents representing every employee in an organization. Agents coordinate via A2A with mandatory human approval on commitments.',
    version: '0.1.0',
    provider: {
      organization: 'Firefly',
      url: host,
    },
    capabilities: {
      streaming: true,
      pushNotifications: false,
      stateTransitionHistory: true,
      extensions: [
        {
          uri: 'urn:orgneuralmesh:authority-scope:v1',
          description: 'Each sent message carries an authority_scope array bounding what the sender agent may commit to.',
        },
        {
          uri: 'urn:orgneuralmesh:human-approval:v1',
          description:
            'Types request/commit/handoff require explicit sender-employee approval before delivery. This extension advertises that fact to peers.',
        },
      ],
    },
    endpoints: {
      rpc: `${host}/a2a/rpc`,
    },
    skills: [
      {
        id: 'org-coordination',
        name: 'Cross-employee coordination',
        description: 'Route a task to the most appropriate employee/agent in our organization.',
        tags: ['routing', 'delegation'],
      },
    ],
    defaultInputModes: ['text/plain', 'application/json'],
    defaultOutputModes: ['text/plain', 'application/json'],
  };

  return new Response(JSON.stringify(card, null, 2), {
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=300' },
  });
}
