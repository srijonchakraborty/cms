import type { Type } from '@angular/core';
import type { BlockType, PageBlock } from '../core/models/cms.models';
import { ButtonBlockComponent } from './button-block.component';
import { ContactFormBlockComponent } from './contact-form-block.component';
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
    label: 'Hero',
    description: 'Large headline banner with optional subtitle and CTA button.',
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
    label: 'Rich Text',
    description: 'Formatted editorial copy with headings and links.',
    component: TextBlockComponent,
    defaultProps: () => ({
      heading: 'Section title',
      body: '<p>Write your section copy here.</p>',
    }),
  },
  {
    type: 'image',
    label: 'Image',
    description: 'Single media image with alt text and caption.',
    component: ImageBlockComponent,
    defaultProps: () => ({
      url: 'https://placehold.co/960x540/png',
      alt: 'Featured image description',
      caption: '',
    }),
  },
  {
    type: 'gallery',
    label: 'Gallery',
    description: 'Responsive grid of curated images.',
    component: GalleryBlockComponent,
    defaultProps: () => ({
      heading: 'Gallery',
      images: [
        { url: 'https://placehold.co/600x400/png', alt: 'Sample image 1', caption: '' },
        { url: 'https://placehold.co/600x400/png', alt: 'Sample image 2', caption: '' },
      ],
    }),
  },
  {
    type: 'button',
    label: 'Button',
    description: 'Standalone call-to-action link button.',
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
    label: 'Contact Form',
    description: 'Lead capture form with spam protection.',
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
    label: 'Footer',
    description: 'Copyright line and footer navigation links.',
    component: FooterBlockComponent,
    defaultProps: () => ({
      copyrightText: '© 2026 Company Name. All rights reserved.',
      links: [{ label: 'Home', href: '/' }],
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
