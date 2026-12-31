export interface LocaleMeta {
  code: string;
  name: string;
  nativeName: string;
  dir: 'ltr' | 'rtl';
}

export type TranslationDictionary = Record<string, string>;

export interface RegisteredLocale {
  meta: LocaleMeta;
  messages: TranslationDictionary;
}
