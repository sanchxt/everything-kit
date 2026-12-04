export type CategoryId =
  | 'pdf'
  | 'image'
  | 'media'
  | 'text'
  | 'developer'
  | 'data'
  | 'design'
  | 'calculators'
  | 'converters'
  | 'security'
  | 'files'
  | 'utilities'
  | 'business'
  | 'social'
  | 'student';

export type AudienceId = 'everyone' | 'students' | 'developers' | 'creators' | 'designers' | 'writers' | 'business';

export type EngineId = 'unit-converter' | 'text-transform' | 'calculator' | 'social-image';

export interface ToolMeta {
  slug: string;
  name: string;
  description: string;
  category: CategoryId;
  audiences: AudienceId[];
  keywords?: string[];
  accepts?: string[];
  engine?: EngineId;
  props?: Record<string, string | number | boolean>;
}

export interface Category {
  id: CategoryId;
  name: string;
  blurb: string;
}

export interface Audience {
  id: AudienceId;
  name: string;
  title: string;
  blurb: string;
  featured: string[];
}
