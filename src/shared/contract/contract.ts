import type { Level } from '../levels';

export type Lang = 'fr' | 'de';

export type TermCategory = 'verb' | 'noun' | 'expression' | 'adjective' | 'other';
export const categoryLabels: Record<TermCategory, string> = {
  noun: 'Substantiv',
  verb: 'Verb',
  expression: 'Ausdruck',
  adjective: 'Adjektiv',
  other: 'Sonstiges',
};
export const termCategories = Object.keys(categoryLabels) as TermCategory[];

export type Genus = 'm' | 'f' | 'n' | 'pl' | 'mpl' | 'fpl' | 'npl' | 'm/f';

export interface TermRow {
  id: number;
  lang: Lang;
  category?: TermCategory;
  level?: Level;
  term_text: string;
  genus?: Genus; // only meaningful if category === 'noun'
  needsVowelArticle?: boolean; // only meaningful if lang === 'fr' && category === 'noun'
  ref?: string;
  unitId?: number; // Optional legacy association
  tags?: string[];
  image?: string;
  has_audio: boolean;
}

export interface TermLinkRow {
  fr_id: number;
  de_id: number;
  priority?: number;
}

export interface SentenceRow {
  id: number;
  unitId?: number;
  fr: string; // template string with [] and {surface|#id}
  de: string;
  note?: string;
  has_audio_fr?: boolean;
  has_audio_de?: boolean;
  image?: string;
}
