/**
 * Unit test suite for OutlineIconComponent and OUTLINE_ICON_REGISTRY.
 * Verifies every registered icon key renders valid SVG paths and accessible ARIA attributes.
 */
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { OutlineIconComponent } from './outline-icon.component';
import { OUTLINE_ICON_REGISTRY, OutlineIconName } from './outline-icon.registry';

describe('OutlineIconComponent', () => {
  let fixture: ComponentFixture<OutlineIconComponent>;
  let component: OutlineIconComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [OutlineIconComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(OutlineIconComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    fixture.destroy();
  });

  describe('GoodPathTests', () => {
    it('should render non-empty SVG paths for every key in OUTLINE_ICON_REGISTRY', () => {
      // Arrange
      const allKeys = Object.keys(OUTLINE_ICON_REGISTRY) as OutlineIconName[];
      const renderedCounts: number[] = [];

      // Act
      for (const key of allKeys) {
        fixture.componentRef.setInput('name', key);
        fixture.detectChanges();
        const svg = fixture.nativeElement.querySelector('svg') as SVGElement;
        const paths = Array.from(svg.querySelectorAll('path'));
        renderedCounts.push(paths.length);
        for (const p of paths) {
          expect(p.getAttribute('d')).toBeTruthy();
        }
        expect(svg.getAttribute('viewBox')).toBe('0 0 24 24');
        expect(svg.getAttribute('fill')).toBe('currentColor');
      }

      // Assert
      expect(allKeys.length).toBeGreaterThanOrEqual(25);
      expect(renderedCounts.every((count) => count >= 1)).toBeTrue();
    });

    it('should render role="img" and aria-label when semantic label input is provided', () => {
      // Arrange
      fixture.componentRef.setInput('name', 'search');
      fixture.componentRef.setInput('size', 24);
      fixture.componentRef.setInput('label', 'Buscar producto');

      // Act
      fixture.detectChanges();
      const svg = fixture.nativeElement.querySelector('svg') as SVGElement;

      // Assert
      expect(svg.getAttribute('role')).toBe('img');
      expect(svg.getAttribute('aria-label')).toBe('Buscar producto');
      expect(svg.getAttribute('aria-hidden')).toBeNull();
      expect(svg.getAttribute('width')).toBe('24');
      expect(svg.getAttribute('height')).toBe('24');
    });
  });

  describe('BadPathTests', () => {
    it('should fallback gracefully to info icon paths when an unknown key is provided at runtime', () => {
      // Arrange
      fixture.componentRef.setInput('name', 'non-existent-icon' as OutlineIconName);

      // Act
      fixture.detectChanges();
      const paths = Array.from(fixture.nativeElement.querySelectorAll('svg path')) as SVGPathElement[];

      // Assert
      expect(component.iconPaths()).toEqual(OUTLINE_ICON_REGISTRY.info.paths);
      expect(paths.length).toBe(OUTLINE_ICON_REGISTRY.info.paths.length);
      expect(paths[0].getAttribute('d')).toBe(OUTLINE_ICON_REGISTRY.info.paths[0].d);
    });
  });

  describe('NeutralPathTests', () => {
    it('should default to size 18, aria-hidden="true", and preserve fill-rule/clip-rule attributes', () => {
      // Arrange
      fixture.componentRef.setInput('name', 'math');

      // Act
      fixture.detectChanges();
      const svg = fixture.nativeElement.querySelector('svg') as SVGElement;
      const path = svg.querySelector('path') as SVGPathElement;

      // Assert
      expect(svg.getAttribute('width')).toBe('18');
      expect(svg.getAttribute('height')).toBe('18');
      expect(svg.getAttribute('aria-hidden')).toBe('true');
      expect(svg.getAttribute('role')).toBeNull();
      expect(svg.getAttribute('aria-label')).toBeNull();
      expect(path.getAttribute('fill-rule')).toBe('evenodd');
      expect(path.getAttribute('clip-rule')).toBe('evenodd');
    });
  });
});
