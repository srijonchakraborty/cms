import type { Type } from '@angular/core';
import type { BlockType, PageBlock } from '../core/models/cms.models';
import { ButtonBlockComponent } from './button-block.component';
import { ContactFormBlockComponent } from './contact-form-block.component';
import { FacebookPostBlockComponent } from './facebook-post-block.component';
import { FooterBlockComponent } from './footer-block.component';
import { GalleryBlockComponent } from './gallery-block.component';
import { HeroBlockComponent } from './hero-block.component';
import { ImageBlockComponent } from './image-block.component';
import { TextBlockComponent } from './text-block.component';

export interface BlockDefinition {
  type: BlockType;
  label: string;
  description: string;
  component: Type<unknown>;
  defaultProps: () => Record<string, unknown>;
}

const REGISTRY_ENTRIES: BlockDefinition[] = [
  {
    type: 'hero',
    label: 'Top Banner',
    description: 'Big headline, short intro & main button at the top.',
    component: HeroBlockComponent,
    defaultProps: () => ({
      heading: 'Build clarity at scale',
      subheading: 'Design structured pages without writing code.',
      ctaLabel: 'Get started',
      ctaHref: '#contact',
      align: 'left',
    }),
  },
  {
    type: 'text',
    label: 'Text & Story',
    description: 'Write paragraphs, headings, lists, or owner details.',
    component: TextBlockComponent,
    defaultProps: () => ({
      heading: 'Section title',
      body: '<p>Write your section copy here.</p>',
    }),
  },
  {
    type: 'image',
    label: 'Single Photo',
    description: 'Show one large photo with a title.',
    component: ImageBlockComponent,
    defaultProps: () => ({
      url: 'https://placehold.co/960x540/png',
      alt: 'Featured image description',
      caption: '',
    }),
  },
  {
    type: 'gallery',
    label: 'Photo Grid',
    description: 'Display multiple cakes or products in neat cards with category filters.',
    component: GalleryBlockComponent,
    defaultProps: () => ({
      heading: 'Gallery',
      showCategoryFilter: true,
      categories: [],
      images: [
        { url: 'https://placehold.co/600x400/png', alt: 'Sample image 1', caption: '', category: '' },
        { url: 'https://placehold.co/600x400/png', alt: 'Sample image 2', caption: '', category: '' },
      ],
    }),
  },
  {
    type: 'button',
    label: 'Action Button',
    description: 'A clickable button that opens another page or link.',
    component: ButtonBlockComponent,
    defaultProps: () => ({
      label: 'Learn more',
      href: '/about',
      variant: 'primary',
      openInNewTab: false,
    }),
  },
  {
    type: 'contact_form',
    label: 'Contact / Order Form',
    description: 'Let visitors send you messages or orders.',
    component: ContactFormBlockComponent,
    defaultProps: () => ({
      formKey: 'contact',
      heading: 'Get in touch',
      submitLabel: 'Send message',
      fields: [
        { name: 'name', label: 'Name', type: 'text', required: true },
        { name: 'email', label: 'Email', type: 'email', required: true },
        { name: 'message', label: 'Message', type: 'textarea', required: true },
      ],
    }),
  },
  {
    type: 'footer',
    label: 'Bottom Footer',
    description: 'Copyright line and helpful links at the bottom.',
    component: FooterBlockComponent,
    defaultProps: () => ({
      copyrightText: '© 2026 Company Name. All rights reserved.',
      links: [{ label: 'Home', href: '/' }],
    }),
  },
  {
    type: 'facebook_post',
    label: 'Facebook Post',
    description: 'Publish a Facebook post card with caption, photo, and link to Facebook.',
    component: FacebookPostBlockComponent,
    defaultProps: () => ({
      heading: 'Latest from Facebook',
      authorName: 'Our Facebook Page',
      postUrl: 'https://www.facebook.com',
      publishedDate: 'Today',
      caption: 'Share your latest Facebook update with website visitors.',
      ctaLabel: 'View on Facebook',
      displayStyle: 'card',
    }),
  },
];

const REGISTRY_MAP = new Map<string, BlockDefinition>(
  REGISTRY_ENTRIES.map((entry) => [entry.type, entry]),
);

export const BLOCK_DEFINITIONS: readonly BlockDefinition[] = REGISTRY_ENTRIES;

export function getBlockDefinition(type: string): BlockDefinition | null {
  return REGISTRY_MAP.get(type) ?? null;
}

export function getBlockComponent(type: string): Type<unknown> | null {
  return REGISTRY_MAP.get(type)?.component ?? null;
}

export function createDefaultBlock(type: BlockType): PageBlock {
  const def = REGISTRY_MAP.get(type);
  const randomSuffix =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : String(Date.now());
  return {
    id: `${type}_${randomSuffix}`,
    type,
    props: def ? def.defaultProps() : {},
  };
}
