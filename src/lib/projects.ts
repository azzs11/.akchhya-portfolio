/*
  every project on the site, from two sources:
  1. src/content/projects.yaml: the ones i've written up by hand. these always
     win, keep their own order, and carry role, status and results.
  2. src/data/github.json: the daily github sync. a repo already covered by
     the yaml (matched on its github link) is skipped; every other repo gets
     the same row, built only from what github says about it.
  hand-written first, then synced repos by most recent push.
*/
import { getCollection, type CollectionEntry } from 'astro:content';
import repos from '../data/github.json';

type Data = CollectionEntry<'projects'>['data'];

export interface Project {
  id: string;
  source: 'yaml' | 'github';
  data: Omit<Data, 'role' | 'order' | 'paper'> & { role?: string };
}

interface Repo {
  name: string;
  url: string;
  description: string;
  homepage?: string;
  language?: string;
  topics: string[];
  created: string; // yyyy-mm-dd
  pushed: string;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const month = (iso: string) => `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;

/** "nov 2025 – nov 2026", or one month when it started and last moved in the same one */
function span(created: string, pushed: string) {
  const a = month(created);
  const b = month(pushed);
  return a === b ? a : `${a} – ${b}`;
}

/** "customer-retention-analysis" → "Customer retention analysis" */
function title(name: string) {
  const words = name.replace(/[-_]+/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const norm = (url: string) => url.toLowerCase().replace(/\/+$/, '');

function fromRepo(r: Repo): Project {
  const stack = [r.language, ...r.topics].filter((s): s is string => Boolean(s));
  return {
    id: `gh-${r.name.toLowerCase()}`,
    source: 'github',
    data: {
      title: title(r.name),
      summary: r.description,
      dates: span(r.created, r.pushed),
      stack,
      tags: [...new Set(stack.map((s) => s.toLowerCase()))],
      links: [
        { label: 'github', href: r.url, show: true },
        ...(r.homepage ? [{ label: 'site', href: r.homepage, show: true }] : []),
      ],
    },
  };
}

export async function getProjects(): Promise<Project[]> {
  const written = (await getCollection('projects')).sort((a, b) => a.data.order - b.data.order);
  const covered = new Set(written.flatMap((p) => p.data.links.map((l) => norm(l.href))));

  const synced = (repos as Repo[]).filter((r) => !covered.has(norm(r.url))).map(fromRepo);

  return [...written.map((p): Project => ({ id: p.id, source: 'yaml', data: p.data })), ...synced];
}
