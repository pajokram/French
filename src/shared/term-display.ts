import { TermRow } from './contract/contract';
import { getArticle } from './helpers/language';
export function articlePrefix(term: TermRow): string {
  if (term.category !== 'noun' || !term.genus) return '';
  const article = getArticle(term.lang, term.genus, term.needsVowelArticle);
  return !article || article === "l'" ? article : article + ' ';
}

export function label(term: TermRow) {
  const word = term.term_text.replace(/[{}]/g, '').trim();
  return word ? articlePrefix(term) + word : '';
}

export function fold(value: string) {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/œ/g, 'oe')
    .replace(/ß/g, 'ss')
    .replace(/’/g, "'");
}
