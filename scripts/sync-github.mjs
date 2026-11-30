/*
  pulls my public github repos into src/data/github.json for /build.

  keeps: public, not a fork, not archived, not empty, and with a description
  (the description is the line the site shows, so a repo without one stays
  hidden until i write it). skips the profile repo and this site.

  if anything goes wrong (network, rate limit, an empty answer) it writes
  nothing and exits 1, so the last good data stays in place.

  run: npm run sync:github   (uses GITHUB_TOKEN when set, for the higher rate limit)
*/
import { readFile, writeFile } from 'node:fs/promises';

const USER = 'azzs11';
const OUT = new URL('../src/data/github.json', import.meta.url);
const SKIP = new Set([USER.toLowerCase(), '.akchhya-portfolio']);

const headers = {
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
  'User-Agent': 'portfolio-sync',
};
if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

async function fetchRepos() {
  const all = [];
  for (let page = 1; ; page++) {
    const res = await fetch(`https://api.github.com/users/${USER}/repos?type=owner&per_page=100&page=${page}`, { headers });
    if (!res.ok) throw new Error(`github answered ${res.status} ${res.statusText}`);
    const batch = await res.json();
    all.push(...batch);
    if (batch.length < 100) return all;
  }
}

try {
  const repos = (await fetchRepos())
    .filter((r) => !r.private && !r.fork && !r.archived && r.size > 0)
    .filter((r) => !SKIP.has(r.name.toLowerCase()))
    .filter((r) => r.description?.trim())
    .map((r) => ({
      name: r.name,
      url: r.html_url,
      description: r.description.trim(),
      homepage: r.homepage || undefined,
      language: r.language || undefined,
      topics: [...(r.topics ?? [])].sort(),
      created: r.created_at.slice(0, 10),
      pushed: r.pushed_at.slice(0, 10),
    }))
    .sort((a, b) => b.pushed.localeCompare(a.pushed) || a.name.localeCompare(b.name));

  if (repos.length === 0) throw new Error('no repos came back, keeping the last data');

  const next = JSON.stringify(repos, null, 2) + '\n';
  const prev = await readFile(OUT, 'utf8').catch(() => '');
  if (next === prev) {
    console.log(`github: ${repos.length} repos, nothing changed`);
  } else {
    await writeFile(OUT, next);
    console.log(`github: wrote ${repos.length} repos`);
  }
} catch (err) {
  console.error(`github sync failed: ${err.message}`);
  process.exit(1);
}
