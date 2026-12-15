import { Genus, Lang } from '../contract/contract';

export function reverseLanguage(lang: Lang): Lang {
  return lang === 'fr' ? 'de' : 'fr';
}

// ---------- Genus / Artikel ----------

export function beautifyGenus(genus?: Genus): string {
  if (!genus) {
    return '';
  }

  switch (genus) {
    case 'm':
      return 'm.';
    case 'f':
      return 'f.';
    case 'n':
      return 'n.';
    case 'pl':
      return 'pl.';
    case 'mpl':
      return 'm.pl.';
    case 'fpl':
      return 'f.pl.';
    case 'npl':
      return 'n.pl.';
    case 'm/f':
      return 'm./f.';
    default:
      return '';
  }
}

export function getArticle(language: Lang, genus?: Genus, needsFrenchVowelArticle = false): string {
  if (!genus) {
    return '?';
  }

  if (language === 'de') {
    switch (genus) {
      case 'm':
        return 'der';
      case 'f':
        return 'die';
      case 'n':
        return 'das';
      case 'pl':
      case 'mpl':
      case 'fpl':
      case 'npl':
        return 'die';
      case 'm/f':
        return 'der/die';
      default:
        return '';
    }
  }

  // fr
  if (needsFrenchVowelArticle) {
    return "l'";
  }
  switch (genus) {
    case 'm':
      return 'le';
    case 'f':
      return 'la';
    case 'pl':
    case 'mpl':
    case 'fpl':
    case 'npl':
      return 'les';
    case 'm/f':
      return 'le/la';
    default:
      return '';
  }
}
