import type { LabelType } from './types.ts';

interface UiText {
  labels: Record<LabelType, string>;
  /** Text of the empty first option of a select. */
  choose: string;
}

/**
 * Words the widget writes into the page, by language. A page in any other
 * language gets English; README explains how to use your own words.
 */
export const UI_TEXT = {
  en: {
    labels: {
      area: 'Area',
      canton: 'Canton',
      county: 'County',
      department: 'Department',
      district: 'District',
      do_si: 'Province',
      emirate: 'Emirate',
      governorate: 'Governorate',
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
      canton: 'Kanton',
      county: 'Kontluk',
      department: 'Departman',
      district: 'Bölge',
      do_si: 'İl',
      emirate: 'Emirlik',
      governorate: 'İl',
      island: 'Ada',
      parish: 'Bölge',
      prefecture: 'İl',
      province: 'İl',
      region: 'Bölge',
      state: 'Eyalet',
    },
    choose: 'Seçiniz…',
  },
  de: {
    labels: {
      area: 'Gebiet',
      canton: 'Kanton',
      county: 'Grafschaft',
      department: 'Departamento',
      district: 'Bezirk',
      do_si: 'Provinz',
      emirate: 'Emirat',
      governorate: 'Gouvernement',
      island: 'Insel',
      parish: 'Gemeinde',
      prefecture: 'Präfektur',
      province: 'Provinz',
      region: 'Region',
      state: 'Bundesstaat',
    },
    choose: 'Bitte wählen…',
  },
  es: {
    labels: {
      area: 'Área',
      canton: 'Cantón',
      county: 'Condado',
      department: 'Departamento',
      district: 'Distrito',
      do_si: 'Provincia',
      emirate: 'Emirato',
      governorate: 'Gobernación',
      island: 'Isla',
      parish: 'Parroquia',
      prefecture: 'Prefectura',
      province: 'Provincia',
      region: 'Región',
      state: 'Estado',
    },
    choose: 'Seleccionar…',
  },
  fr: {
    labels: {
      area: 'Zone',
      canton: 'Canton',
      county: 'Comté',
      department: 'Département',
      district: 'District',
      do_si: 'Province',
      emirate: 'Émirat',
      governorate: 'Gouvernorat',
      island: 'Île',
      parish: 'Paroisse',
      prefecture: 'Préfecture',
      province: 'Province',
      region: 'Région',
      state: 'État',
    },
    choose: 'Choisir…',
  },
  it: {
    labels: {
      area: 'Area',
      canton: 'Cantone',
      county: 'Contea',
      department: 'Dipartimento',
      district: 'Distretto',
      do_si: 'Provincia',
      emirate: 'Emirato',
      governorate: 'Governatorato',
      island: 'Isola',
      parish: 'Parrocchia',
      prefecture: 'Prefettura',
      province: 'Provincia',
      region: 'Regione',
      state: 'Stato',
    },
    choose: 'Seleziona…',
  },
  nl: {
    labels: {
      area: 'Gebied',
      canton: 'Kanton',
      county: 'Graafschap',
      department: 'Departement',
      district: 'District',
      do_si: 'Provincie',
      emirate: 'Emiraat',
      governorate: 'Gouvernement',
      island: 'Eiland',
      parish: 'Parochie',
      prefecture: 'Prefectuur',
      province: 'Provincie',
      region: 'Regio',
      state: 'Staat',
    },
    choose: 'Kies…',
  },
  pt: {
    labels: {
      area: 'Área',
      canton: 'Cantão',
      county: 'Condado',
      department: 'Departamento',
      district: 'Distrito',
      do_si: 'Província',
      emirate: 'Emirado',
      governorate: 'Província',
      island: 'Ilha',
      parish: 'Paróquia',
      prefecture: 'Prefeitura',
      province: 'Província',
      region: 'Região',
      state: 'Estado',
    },
    choose: 'Selecionar…',
  },
} satisfies Record<string, UiText>;

export type UiLanguage = keyof typeof UI_TEXT;

export const UI_LANGUAGES = Object.keys(UI_TEXT) as UiLanguage[];

export const LABEL_TYPES = Object.keys(UI_TEXT.en.labels) as LabelType[];

/** The language of a page language tag by its first part ("pt-BR" -> pt); English when it has no words here. */
export function uiLanguage(lang: string | null | undefined): UiLanguage {
  const primary = /^([a-z]{2,3})(?:[-_]|$)/i.exec(lang ?? '')?.[1]?.toLowerCase();
  return primary !== undefined && (UI_LANGUAGES as string[]).includes(primary) ? (primary as UiLanguage) : 'en';
}
