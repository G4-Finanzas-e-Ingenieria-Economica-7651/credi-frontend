import { Component, computed, input } from '@angular/core';
import {
  OUTLINE_ICON_REGISTRY,
  OutlineIconName,
  OutlineIconPath,
} from './outline-icon.registry';

/**
 * Renders official Outline Icons SVG `<path>` geometry with accessible `aria-hidden` or `role="img"` semantics.
 */
@Component({
  selector: 'app-outline-icon',
  standalone: true,
  styles: [
    `
      :host {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        line-height: 0;
      }
    `,
  ],
  template: `
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      [attr.width]="size()"
      [attr.height]="size()"
      [attr.aria-hidden]="label() ? null : 'true'"
      [attr.role]="label() ? 'img' : null"
      [attr.aria-label]="label() || null"
      class="shrink-0 block"
      xmlns="http://www.w3.org/2000/svg"
    >
      @for (p of iconPaths(); track $index) {
        <path
          [attr.d]="p.d"
          [attr.fill-rule]="p.fillRule ?? null"
          [attr.clip-rule]="p.clipRule ?? null"
        />
      }
    </svg>
  `,
})
export class OutlineIconComponent {
  /** Official Outline icon key from OUTLINE_ICON_REGISTRY. */
  public readonly name = input.required<OutlineIconName>();

  /** Rendered square size in CSS pixels (defaults to 18). */
  public readonly size = input<number>(18);

  /** Optional accessible text label; when omitted, the SVG is decorative (`aria-hidden="true"`). */
  public readonly label = input<string>('');

  /** Resolved SVG path list for the active icon name. */
  public readonly iconPaths = computed<readonly OutlineIconPath[]>(() => {
    const def = OUTLINE_ICON_REGISTRY[this.name()];
    return def ? def.paths : OUTLINE_ICON_REGISTRY.info.paths;
  });
}
