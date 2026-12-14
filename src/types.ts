/** What a country calls the region line of its addresses. */
export type LabelType =
  | 'area'
  | 'canton'
  | 'county'
  | 'department'
  | 'district'
  | 'do_si'
  | 'emirate'
  | 'governorate'
  | 'island'
  | 'parish'
  | 'prefecture'
  | 'province'
  | 'region'
  | 'state';

export interface Country {
  /** ISO 3166-1 alpha-2 code, e.g. "TR". */
  code: string;
  /** ISO 3166-1 alpha-3 code, e.g. "TUR". */
  alpha3: string;
  /** ISO 3166-1 numeric code as three digits, e.g. "792". */
  numeric: string;
  /** Country name in the requested language (English ISO name when the runtime has no translation). */
  name: string;
}

export interface Region {
  /** ISO 3166-2 code, e.g. "TR-34". */
  code: string;
  /** Name as ISO publishes it, in the country's own language, e.g. "İstanbul". */
  name: string;
  /** ISO subdivision category, e.g. "Province". */
  type: string;
  /** Code of the region this one belongs to, when it is not a top-level subdivision. */
  parent?: string;
}

/** How the region field of an address form should behave for a country. */
export interface AddressField {
  /** Whether addresses in this country have a region line worth asking for. */
  show: boolean;
  /** Whether the post needs it (always false when the field is hidden). */
  required: boolean;
  /** What the region is called, e.g. "state" or "prefecture". */
  label: LabelType;
}

/** A region as stored in the data files: [code, name, type, parent?]. */
export type RegionTuple = readonly [code: string, name: string, type: string, parent?: string];

/** Content of one country's data file, dist/regions/XX.json. */
export interface CountryFile {
  field: AddressField;
  /** The regions to offer on an address form, already sorted for display. */
  regions: readonly RegionTuple[];
}
