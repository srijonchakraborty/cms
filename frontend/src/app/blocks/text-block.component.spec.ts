import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { TextBlockComponent } from './text-block.component';

describe('TextBlockComponent', () => {
  it('sanitizes dangerous script tags and event handlers before rendering', () => {
    TestBed.configureTestingModule({
      imports: [TextBlockComponent],
    });

    const fixture = TestBed.createComponent(TextBlockComponent);
    fixture.componentRef.setInput('props', {
      heading: 'Safe Heading',
      body: '<p onclick="alert(1)">Clean copy</p><script>alert("xss")</script>',
    });
    fixture.detectChanges();

    const html = (fixture.nativeElement as HTMLElement).innerHTML;
    expect(html).toContain('Safe Heading');
    expect(html).toContain('Clean copy');
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('onclick');
  });
});
