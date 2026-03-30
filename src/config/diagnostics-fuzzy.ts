export function getClosestValue(value: string, candidates: string[]): string | null {
  if (candidates.length === 0) {
    return null;
  }

  const normalizedValue = normalizeCandidate(value);
  for (const candidate of candidates) {
    if (normalizeCandidate(candidate) === normalizedValue) {
      return candidate;
    }
  }

  let closest: { candidate: string; distance: number } | null = null;

  for (const candidate of candidates) {
    const distance = levenshteinDistance(normalizedValue, normalizeCandidate(candidate));
    if (!closest || distance < closest.distance) {
      closest = { candidate, distance };
    }
  }

  if (!closest) {
    return null;
  }

  const maxDistance = Math.max(2, Math.floor(normalizedValue.length * 0.35));
  return closest.distance <= maxDistance ? closest.candidate : null;
}

function normalizeCandidate(value: string): string {
  return value.trim().toLowerCase().replace(/[_\s]+/g, '-');
}

function levenshteinDistance(left: string, right: string): number {
  const rows = left.length + 1;
  const cols = right.length + 1;
  const matrix = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));

  for (let row = 0; row < rows; row += 1) {
    matrix[row][0] = row;
  }
  for (let col = 0; col < cols; col += 1) {
    matrix[0][col] = col;
  }

  for (let row = 1; row < rows; row += 1) {
    for (let col = 1; col < cols; col += 1) {
      const cost = left[row - 1] === right[col - 1] ? 0 : 1;
      matrix[row][col] = Math.min(
        matrix[row - 1][col] + 1,
        matrix[row][col - 1] + 1,
        matrix[row - 1][col - 1] + cost,
      );
    }
  }

  return matrix[rows - 1][cols - 1];
}
