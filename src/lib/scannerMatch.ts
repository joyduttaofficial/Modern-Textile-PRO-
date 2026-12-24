import type { FabricRoll, Product, ProductVariant } from './types.ts';

export type ScanMatchResult =
  | {
      status: 'found';
      roll: FabricRoll;
      matchedBy: 'roll_id' | 'roll_code' | 'roll_barcode' | 'variant' | 'product';
      candidateCount: number;
      rawCode: string;
    }
  | {
      status: 'depleted';
      roll: FabricRoll;
      rawCode: string;
    }
  | {
      status: 'rejected';
      roll: FabricRoll;
      reason: string;
      rawCode: string;
    }
  | {
      status: 'not_found';
      query: string;
    };

interface ParsedPayload {
  rollId?: string;
  rollCode?: string;
  barcode?: string;
  sku?: string;
}

export function extractScanTokens(rawCode: string): ParsedPayload & { plain: string } {
  const trimmed = rawCode.trim();
  if (!trimmed) return { plain: '' };

  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const obj = JSON.parse(trimmed) as Record<string, unknown>;
      return {
        plain: trimmed,
        rollId: typeof obj.rollId === 'string' ? obj.rollId.trim() : typeof obj.id === 'string' ? obj.id.trim() : undefined,
        rollCode: typeof obj.rollCode === 'string' ? obj.rollCode.trim() : undefined,
        barcode: typeof obj.barcode === 'string' ? obj.barcode.trim() : undefined,
        sku: typeof obj.sku === 'string' ? obj.sku.trim() : undefined,
      };
    } catch {
      // Fallback to raw string matching if JSON is malformed
    }
  }

  return { plain: trimmed };
}

function norm(value: string | undefined | null): string {
  return (value || '').trim().toLowerCase();
}

function pickBestRoll(candidates: FabricRoll[], strategy: 'manual' | 'fifo'): FabricRoll {
  return [...candidates].sort((a, b) =>
    strategy === 'fifo'
      ? a.rollCode.localeCompare(b.rollCode)
      : b.remainingLengthScaled - a.remainingLengthScaled
  )[0];
}

/**
 * Resolves any scanned QR JSON payload or 1D barcode string against physical fabric rolls,
 * falling back to variant or product barcode/SKU lookups for rapid POS billing.
 */
export function matchScannedRoll(
  rawCode: string,
  rolls: FabricRoll[],
  products: Product[] = [],
  variants: ProductVariant[] = [],
  strategy: 'manual' | 'fifo' = 'manual'
): ScanMatchResult {
  const tokens = extractScanTokens(rawCode);
  const query = tokens.rollCode || tokens.barcode || tokens.sku || tokens.rollId || tokens.plain;
  if (!query) {
    return { status: 'not_found', query: rawCode };
  }

  const targetRollId = norm(tokens.rollId);
  const targetRollCode = norm(tokens.rollCode);
  const targetBarcode = norm(tokens.barcode);
  const targetPlain = norm(tokens.plain);

  // 1. Direct roll matches (highest priority)
  const directMatches: Array<{ roll: FabricRoll; by: 'roll_id' | 'roll_code' | 'roll_barcode' }> = [];

  for (const r of rolls) {
    const rId = norm(r.id);
    const rCode = norm(r.rollCode);
    const rBar = norm(r.barcode);

    if ((targetRollId && rId === targetRollId) || (!tokens.rollId && rId === targetPlain)) {
      directMatches.push({ roll: r, by: 'roll_id' });
    } else if (
      (targetRollCode && rCode === targetRollCode) ||
      (targetBarcode && rCode === targetBarcode) ||
      rCode === targetPlain
    ) {
      directMatches.push({ roll: r, by: 'roll_code' });
    } else if (
      rBar &&
      ((targetBarcode && rBar === targetBarcode) ||
        (targetRollCode && rBar === targetRollCode) ||
        rBar === targetPlain)
    ) {
      directMatches.push({ roll: r, by: 'roll_barcode' });
    }
  }

  if (directMatches.length > 0) {
    const inStock = directMatches.filter((m) => m.roll.remainingLengthScaled > 0);
    if (inStock.length > 0) {
      return {
        status: 'found',
        roll: inStock[0].roll,
        matchedBy: inStock[0].by,
        candidateCount: inStock.length,
        rawCode,
      };
    }
    return {
      status: 'depleted',
      roll: directMatches[0].roll,
      rawCode,
    };
  }

  // 2. Variant SKU / Barcode match
  const lookupKeys = new Set([norm(tokens.sku), targetBarcode, targetPlain].filter(Boolean));
  const matchedVariant = variants.find(
    (v) => (v.sku && lookupKeys.has(norm(v.sku))) || (v.barcode && lookupKeys.has(norm(v.barcode)))
  );
  if (matchedVariant) {
    const variantRolls = rolls.filter((r) => r.variantId === matchedVariant.id);
    const inStock = variantRolls.filter((r) => r.remainingLengthScaled > 0);
    if (inStock.length > 0) {
      return {
        status: 'found',
        roll: pickBestRoll(inStock, strategy),
        matchedBy: 'variant',
        candidateCount: inStock.length,
        rawCode,
      };
    }
    if (variantRolls.length > 0) {
      return { status: 'depleted', roll: variantRolls[0], rawCode };
    }
  }

  // 3. Product SKU / Barcode match
  const matchedProduct = products.find(
    (p) => (p.sku && lookupKeys.has(norm(p.sku))) || (p.barcode && lookupKeys.has(norm(p.barcode)))
  );
  if (matchedProduct) {
    const productRolls = rolls.filter((r) => r.productId === matchedProduct.id);
    const inStock = productRolls.filter((r) => r.remainingLengthScaled > 0);
    if (inStock.length > 0) {
      return {
        status: 'found',
        roll: pickBestRoll(inStock, strategy),
        matchedBy: 'product',
        candidateCount: inStock.length,
        rawCode,
      };
    }
    if (productRolls.length > 0) {
      return { status: 'depleted', roll: productRolls[0], rawCode };
    }
  }

  return { status: 'not_found', query };
}
