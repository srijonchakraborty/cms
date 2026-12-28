import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { asString, safeImageUrl } from './safe-url';

@Component({
  selector: 'app-image-block',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="image-block">
      @if (imageUrl(); as url) {
        <img [src]="url" [alt]="alt()" loading="lazy" />
      } @else {
        <div class="image-placeholder">No valid image URL configured</div>
      }
      @if (caption()) {
        <figcaption class="caption">{{ caption() }}</figcaption>
      }
    </figure>
  `,
  styles: [
    `
      .image-block {
        margin: 0;
      }
      img {
        display: block;
        width: 100%;
        max-height: 520px;
        object-fit: cover;
        border-radius: var(--radius-lg);
        border: 1px solid var(--border-hairline);
      }
      .image-placeholder {
        padding: 36px;
        text-align: center;
        border: 1px dashed var(--border-strong);
        border-radius: var(--radius-lg);
        color: var(--ink-muted);
      }
      .caption {
        margin-top: 8px;
        font-size: 12px;
        color: var(--ink-muted);
      }
    `,
  ],
})
export class ImageBlockComponent {
  readonly props = input<Record<string, unknown>>({});

  readonly imageUrl = computed(() => safeImageUrl(this.props()['url']));
  readonly alt = computed(() => asString(this.props()['alt'], 'Image'));
  readonly caption = computed(() => asString(this.props()['caption']));
}
