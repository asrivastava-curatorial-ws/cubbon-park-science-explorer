import { validateTopic, type Topic } from './types';
import appJson from './en/app.json';
import evaluationJson from './en/evaluation.json';
import parkJson from './park.json';

// Every topic file in src/content/en/topics/ is picked up automatically.
// Add a file, give it an `order`, and it appears in the app.
const topicFiles = import.meta.glob('./en/topics/*.json', { eager: true, import: 'default' }) as Record<string, unknown>;

export const topics: Topic[] = Object.values(topicFiles)
  .map(validateTopic)
  .sort((a, b) => a.order - b.order);

const byId = new Map(topics.map((t) => [t.id, t]));

export const getTopic = (id: string | undefined): Topic | undefined => (id ? byId.get(id) : undefined);

const photoFiles = import.meta.glob('../assets/photos/*.{jpg,jpeg,png,webp}', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

/** Resolve a picture file name from content JSON to its bundled URL. */
export function photoUrl(src: string | undefined): string | undefined {
  return src ? photoFiles[`../assets/photos/${src}`] : undefined;
}

export const app = appJson;

export interface KnowledgeItem {
  id: string;
  topic: string;
  question: string;
  choices: { id: string; text: string }[];
  answer: string;
}

export interface LikertItem {
  id: string;
  text: string;
}

export const evaluation = evaluationJson as {
  minTopicsBeforePost: number;
  knowledge: KnowledgeItem[];
  sus: LikertItem[];
  experience: LikertItem[];
};

export interface Spot {
  topic: string;
  lat: number;
  lon: number;
  /** Metres. How wide an area to search around the pin. */
  radius: number;
  /** False until someone has stood there with the curator tool. */
  verified: boolean;
  hint: string;
}

export interface Park {
  /** True while the base map is the hand-drawn placeholder and not real survey data. */
  sketch: boolean;
  center: [number, number];
  bounds: [[number, number], [number, number]];
  start: { name: string; lat: number; lon: number; note: string };
  spots: Spot[];
}

export const park = parkJson as unknown as Park;

export const spotFor = (topicId: string): Spot | undefined => park.spots.find((s) => s.topic === topicId);
