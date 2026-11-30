/**
 * Unit test suite for offline stock product catalog and accent-normalizing search helper.
 * Verifies curated product matches, ranking order, and empty or unknown query behavior.
 */
import { searchOfflineStockImages, STOCK_PRODUCT_IMAGES } from './stock-products-catalog';

describe('stock-products-catalog', () => {
  describe('GoodPathTests', () => {
    it('should match azucar rubia, arroz, leche, detergente, and pan frances with local JPG paths', () => {
      // Arrange
      const queries = [
        { q: 'azucar rubia', expectedId: 'azucar-rubia' },
        { q: 'arroz', expectedId: 'arroz-superior' },
        { q: 'leche', expectedId: 'leche-evaporada' },
        { q: 'detergente', expectedId: 'detergente-polvo' },
        { q: 'pan frances', expectedId: 'pan-frances' },
      ];

      // Act
      const results = queries.map((entry) => ({
        expectedId: entry.expectedId,
        matches: searchOfflineStockImages(entry.q),
      }));

      // Assert
      for (const entry of results) {
        expect(entry.matches.length).toBeGreaterThan(0);
        expect(entry.matches.some((item) => item.id === entry.expectedId)).toBeTrue();
        expect(entry.matches[0].imageUrl.startsWith('/assets/products/')).toBeTrue();
        expect(entry.matches[0].imageUrl.endsWith('.jpg')).toBeTrue();
      }
      expect(results[0].matches[0].id).toBe('azucar-rubia');
      expect(results[4].matches[0].id).toBe('pan-frances');
    });

    it('should match accent-insensitive category names and exact labels cleanly', () => {
      // Arrange
      const exactLabelQuery = 'Arroz superior 5 kg';
      const categoryQuery = 'Panadería';

      // Act
      const exactMatches = searchOfflineStockImages(exactLabelQuery);
      const categoryMatches = searchOfflineStockImages(categoryQuery, 10);

      // Assert
      expect(exactMatches[0].id).toBe('arroz-superior');
      expect(categoryMatches.length).toBeGreaterThanOrEqual(5);
      expect(categoryMatches.some((item) => item.id === 'pan-frances')).toBeTrue();
    });
  });

  describe('BadPathTests', () => {
    it('should return an empty array for unknown product queries or invalid limits', () => {
      // Arrange
      const unknownQuery = 'producto-inexistente-xyz-999';

      // Act
      const unknownResults = searchOfflineStockImages(unknownQuery);
      const zeroLimitResults = searchOfflineStockImages('arroz', 0);
      const negativeLimitResults = searchOfflineStockImages('arroz', -3);
      const nanLimitResults = searchOfflineStockImages('arroz', Number.NaN);

      // Assert
      expect(unknownResults).toEqual([]);
      expect(zeroLimitResults).toEqual([]);
      expect(negativeLimitResults).toEqual([]);
      expect(nanLimitResults).toEqual([]);
    });
  });

  describe('NeutralPathTests', () => {
    it('should return curated defaults up to limit on empty queries and keep unique valid catalog metadata', () => {
      // Arrange
      const uniqueIds = new Set(STOCK_PRODUCT_IMAGES.map((item) => item.id));

      // Act
      const emptyDefault = searchOfflineStockImages('');
      const whitespaceLimited = searchOfflineStockImages('   ', 4);
      const nullSafe = searchOfflineStockImages(null as unknown as string, 3);

      // Assert
      expect(emptyDefault.length).toBe(8);
      expect(whitespaceLimited.length).toBe(4);
      expect(nullSafe.length).toBe(3);
      expect(STOCK_PRODUCT_IMAGES.length).toBe(36);
      expect(uniqueIds.size).toBe(STOCK_PRODUCT_IMAGES.length);
      for (const item of STOCK_PRODUCT_IMAGES) {
        expect(item.imageUrl.startsWith('/assets/products/')).toBeTrue();
        expect(item.sourceUrl.startsWith('https://')).toBeTrue();
        expect(item.keywords.length).toBeGreaterThan(0);
      }
    });
  });
});
