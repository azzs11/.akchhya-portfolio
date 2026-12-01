/*
  the research themes that run through my work, and what carries each one.
  they are the knowledge graph's middle layer: projects and research link to
  themes, so /build and /research meet in one picture.

  projects are named by their id in projects.yaml, or by repo name for a
  project that only comes from the github sync (e.g. refract).
*/
export interface Theme {
  id: string;
  name: string;
  projects: string[];
  /** my independent research (on /research) belongs to this theme */
  research?: boolean;
}

export const themes: Theme[] = [
  { id: 'er', name: 'entity resolution & knowledge graphs', projects: ['itihasa', 'heritagerec'], research: true },
  { id: 'ir', name: 'information retrieval & ranking', projects: ['heritagerec', 'itihasa', 'chronolog'] },
  { id: 'dist', name: 'distributed systems', projects: ['ratelab', 'pigeonhole'] },
  { id: 'rel', name: 'reliability & failure', projects: ['pigeonhole', 'chronolog', 'ratelab'] },
  { id: 'agents', name: 'agents that act safely', projects: ['pigeonhole', 'sprout', 'chronolog'] },
  { id: 'tools', name: 'developer tools', projects: ['sprout', 'refract', 'chronolog'] },
  { id: 'heritage', name: 'cultural heritage', projects: ['itihasa', 'heritagerec'] },
];

/** my independent research, as the /research page describes it */
export const research = {
  name: 'budgeted entity resolution',
  href: '/research#now',
  projects: ['itihasa'], // its data comes from itihasa
};
