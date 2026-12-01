/*
  the knowledge graph, built and laid out at build time.

  nodes: projects (hand-written and synced), research themes, shared stack,
  the published paper and my independent research. edges: a project to its
  themes and stack, the paper to its project, the research to its theme and
  the project its data comes from. stack used by only one project is left
  out: it links nothing.

  the layout is d3-force run to rest here, with a seeded random source, so
  every build draws the same picture and the page ships finished svg.
*/
import { getCollection } from 'astro:content';
import { forceCenter, forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY } from 'd3-force';
import type { SimulationLinkDatum, SimulationNodeDatum } from 'd3-force';
import { getProjects } from './projects';
import { themes, research } from '../data/themes';

export type Kind = 'project' | 'theme' | 'stack' | 'paper' | 'research';

export interface GraphNode {
  id: string;
  kind: Kind;
  label: string;
  href?: string;
  w: number; // drawn size, for collision and the svg
  h: number;
  x: number;
  y: number;
}

export interface GraphLink {
  source: string;
  target: string;
}

export interface Graph {
  width: number;
  height: number;
  nodes: GraphNode[];
  links: GraphLink[];
}

// label sizes in svg units; mono labels are ~0.6em per character
const size = (kind: Kind, label: string) => {
  if (kind === 'theme') return { w: label.length * 9.6, h: 22 };
  if (kind === 'stack') return { w: label.length * 7.2 + 14, h: 16 };
  return { w: label.length * 8.4 + 22, h: 30 };
};

// a small fixed-seed generator, so the layout is the same on every build
function seeded(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

export async function getGraph(): Promise<Graph> {
  const projects = await getProjects();
  const studies = new Set((await getCollection('caseStudies')).map((c) => c.data.project.id));
  const papers = await getCollection('papers');

  // themes name projects by yaml id or by repo name; synced ids are gh-<repo>
  const byName = new Map<string, string>();
  for (const p of projects) {
    byName.set(p.id, p.id);
    if (p.id.startsWith('gh-')) byName.set(p.id.slice(3), p.id);
  }
  const resolve = (name: string) => byName.get(name.toLowerCase());

  const nodes: Omit<GraphNode, 'x' | 'y'>[] = [];
  const links: GraphLink[] = [];
  const add = (id: string, kind: Kind, label: string, href?: string) =>
    nodes.push({ id, kind, label, href, ...size(kind, label) });

  for (const p of projects) {
    const href = studies.has(p.id) ? `/build/${p.id}` : `/build#p-${p.id}`;
    add(`p:${p.id}`, 'project', p.data.title.toLowerCase(), href);
  }

  for (const t of themes) {
    add(`t:${t.id}`, 'theme', t.name);
    for (const name of t.projects) {
      const id = resolve(name);
      if (id) links.push({ source: `p:${id}`, target: `t:${t.id}` });
    }
  }

  // stack shared by two or more projects
  const users = new Map<string, string[]>();
  for (const p of projects) for (const tag of p.data.tags) users.set(tag, [...(users.get(tag) ?? []), p.id]);
  for (const [tag, ids] of users) {
    if (ids.length < 2) continue;
    add(`s:${tag}`, 'stack', tag);
    for (const id of ids) links.push({ source: `p:${id}`, target: `s:${tag}` });
  }

  for (const paper of papers) {
    add(`pa:${paper.id}`, 'paper', `${paper.data.venueShort} paper`, '/research#published');
    const id = paper.data.project && resolve(paper.data.project);
    if (id) links.push({ source: `pa:${paper.id}`, target: `p:${id}` });
  }

  add('r:er', 'research', research.name, research.href);
  for (const t of themes.filter((t) => t.research)) links.push({ source: 'r:er', target: `t:${t.id}` });
  for (const name of research.projects) {
    const id = resolve(name);
    if (id) links.push({ source: 'r:er', target: `p:${id}` });
  }

  // lay it out
  type SimNode = (typeof nodes)[number] & SimulationNodeDatum;
  const sim = forceSimulation<SimNode>(nodes.map((n) => ({ ...n })))
    .randomSource(seeded(11))
    .force(
      'link',
      forceLink<SimNode, SimulationLinkDatum<SimNode>>(links.map((l) => ({ ...l })))
        .id((d) => d.id)
        .distance((l) => ((l.target as SimNode).kind === 'stack' ? 70 : 110))
        .strength(0.5),
    )
    .force('charge', forceManyBody<SimNode>().strength((d) => (d.kind === 'theme' ? -520 : -260)))
    .force('collide', forceCollide<SimNode>((d) => d.w / 2 + 10).iterations(3))
    .force('x', forceX<SimNode>(0).strength(0.03))
    .force('y', forceY<SimNode>(0).strength(0.18)) // a little flatter than tall, to suit the page
    .force('center', forceCenter(0, 0))
    .stop();
  for (let i = 0; i < 400; i++) sim.tick();

  // fit the viewBox to the layout (labels and positions scale together)
  const laid = sim.nodes();
  const pad = 16;
  const minX = Math.min(...laid.map((n) => n.x! - n.w / 2)) - pad;
  const maxX = Math.max(...laid.map((n) => n.x! + n.w / 2)) + pad;
  const minY = Math.min(...laid.map((n) => n.y! - n.h / 2)) - pad;
  const maxY = Math.max(...laid.map((n) => n.y! + n.h / 2)) + pad;

  return {
    width: Math.round(maxX - minX),
    height: Math.round(maxY - minY),
    nodes: laid.map((n) => ({
      id: n.id,
      kind: n.kind,
      label: n.label,
      href: n.href,
      w: n.w,
      h: n.h,
      x: Math.round(n.x! - minX),
      y: Math.round(n.y! - minY),
    })),
    links,
  };
}
