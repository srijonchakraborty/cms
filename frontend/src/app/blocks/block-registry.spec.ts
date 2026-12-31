import { describe, expect, it } from 'vitest';
import type { BlockType } from '../core/models/cms.models';
import {
  BLOCK_DEFINITIONS,
  createDefaultBlock,
  getBlockComponent,
  getBlockDefinition,
} from './block-registry';
import { HeroBlockComponent } from './hero-block.component';
import { TextBlockComponent } from './text-block.component';

describe('Block Registry', () => {
  it('maps all 8 built-in block types to standalone components and defaults', () => {
    const expectedTypes: BlockType[] = [
      'hero',
      'text',
      'image',
      'gallery',
      'button',
      'contact_form',
      'footer',
      'facebook_post',
    ];
    expect(BLOCK_DEFINITIONS.map((d) => d.type)).toEqual(expectedTypes);
    expect(getBlockComponent('hero')).toBe(HeroBlockComponent);
    expect(getBlockComponent('text')).toBe(TextBlockComponent);

    for (const type of expectedTypes) {
      expect(getBlockComponent(type)).not.toBeNull();
      expect(getBlockDefinition(type)).not.toBeNull();
      const created = createDefaultBlock(type);
      expect(created.type).toBe(type);
      expect(created.id).toContain(type);
    }
  });

  it('returns null for unknown or script block types', () => {
    expect(getBlockComponent('custom_script')).toBeNull();
    expect(getBlockDefinition('unknown')).toBeNull();
  });
});
