import type { LabelType } from './types.ts';

export type UiLanguage = 'en' | 'tr';

interface UiText {
  labels: Record<LabelType, string>;
  /** Text of the empty first option of a select. */
  choose: string;
}

/** Words the widget writes into the page. Only English and Turkish ship; see README to change them. */
export const UI_TEXT: Record<UiLanguage, UiText> = {
  en: {
    labels: {
      area: 'Area',
      county: 'County',
      department: 'Department',
      district: 'District',
      do_si: 'Province',
      island: 'Island',
      parish: 'Parish',
      prefecture: 'Prefecture',
      province: 'Province',
      region: 'Region',
      state: 'State',
    },
    choose: 'Select…',
  },
  tr: {
    labels: {
      area: 'Bölge',
      county: 'Kontluk',
      department: 'Departman',
      district: 'Bölge',
      do_si: 'İl',
      island: 'Ada',
      parish: 'Bölge',
      prefecture: 'İl',
      province: 'İl',
      region: 'Bölge',
      state: 'Eyalet',
    },
    choose: 'Seçiniz…',
  },
};

export const LABEL_TYPES = Object.keys(UI_TEXT.en.labels) as LabelType[];

/** "tr", "tr-TR" and "TR" give Turkish; anything else gives English. */
export function uiLanguage(lang: string | null | undefined): UiLanguage {
  return /^tr(?:-|_|$)/i.test(lang ?? '') ? 'tr' : 'en';
}
