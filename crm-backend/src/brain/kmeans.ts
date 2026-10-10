// K-means simple pour clustering de vecteurs embedding BGE-m3.
//
// Pas de dep externe : on implémente le minimum nécessaire (k-means++ init
// + Lloyd iterations). Suffit pour clusteriser quelques centaines de leads
// gagnés en 3-5 personas (taille typique workspace prospection).
//
// Pour 1000+ leads, envisager de déplacer côté Rust (faster blas/candle).
// Pour cette V1 NestJS, k-means JS pur est largement adéquat.

export interface KMeansResult {
  /// Cluster assignment per input vector (length = vectors.length).
  assignments: number[];
  /// Centroids finaux (length = k).
  centroids: number[][];
  /// Indices des points les plus proches de chaque centroid (medoids).
  representatives: number[];
}

/// K-means clustering. `vectors` doivent être de dimension homogène.
/// Retourne assignments + centroids + représentants (point le plus proche
/// de chaque centroid, utile pour exposer des exemples concrets).
export function kmeans(
  vectors: number[][],
  k: number,
  maxIterations = 50,
): KMeansResult {
  if (vectors.length === 0 || k <= 0) {
    return { assignments: [], centroids: [], representatives: [] };
  }
  if (vectors.length <= k) {
    // Moins de points que de clusters → chaque point = son propre cluster.
    return {
      assignments: vectors.map((_, i) => i),
      centroids: vectors.map((v) => [...v]),
      representatives: vectors.map((_, i) => i),
    };
  }

  const dim = vectors[0].length;
  let centroids = kmeansPlusPlusInit(vectors, k);
  let assignments = new Array<number>(vectors.length).fill(0);

  for (let iter = 0; iter < maxIterations; iter++) {
    let changed = false;

    // E-step : assigne chaque point au centroid le plus proche.
    for (let i = 0; i < vectors.length; i++) {
      let best = 0;
      let bestDist = euclideanSquared(vectors[i], centroids[0]);
      for (let c = 1; c < k; c++) {
        const d = euclideanSquared(vectors[i], centroids[c]);
        if (d < bestDist) {
          bestDist = d;
          best = c;
        }
      }
      if (assignments[i] !== best) {
        changed = true;
        assignments[i] = best;
      }
    }

    if (!changed && iter > 0) break;

    // M-step : recalcule chaque centroid comme moyenne des points assignés.
    const newCentroids: number[][] = Array.from({ length: k }, () =>
      new Array<number>(dim).fill(0),
    );
    const counts = new Array<number>(k).fill(0);
    for (let i = 0; i < vectors.length; i++) {
      const c = assignments[i];
      counts[c]++;
      for (let d = 0; d < dim; d++) {
        newCentroids[c][d] += vectors[i][d];
      }
    }
    for (let c = 0; c < k; c++) {
      if (counts[c] === 0) {
        // Cluster vide : on garde l'ancien centroid (évite NaN).
        newCentroids[c] = centroids[c];
      } else {
        for (let d = 0; d < dim; d++) newCentroids[c][d] /= counts[c];
      }
    }
    centroids = newCentroids;
  }

  // Représentants = point le plus proche de chaque centroid (medoid).
  const representatives = new Array<number>(k).fill(0);
  const bestDistPerCluster = new Array<number>(k).fill(Infinity);
  for (let i = 0; i < vectors.length; i++) {
    const c = assignments[i];
    const d = euclideanSquared(vectors[i], centroids[c]);
    if (d < bestDistPerCluster[c]) {
      bestDistPerCluster[c] = d;
      representatives[c] = i;
    }
  }

  return { assignments, centroids, representatives };
}

/// Init k-means++ : 1er centroid au hasard, suivants pondérés par distance²
/// au plus proche centroid existant. Converge ~5× plus vite que init random.
function kmeansPlusPlusInit(vectors: number[][], k: number): number[][] {
  const centroids: number[][] = [];
  // 1er centroid : uniform random
  const firstIdx = Math.floor(Math.random() * vectors.length);
  centroids.push([...vectors[firstIdx]]);

  for (let c = 1; c < k; c++) {
    // Pour chaque point, calcule distance² au plus proche centroid existant.
    const dists = vectors.map((v) =>
      Math.min(...centroids.map((cent) => euclideanSquared(v, cent))),
    );
    const sum = dists.reduce((a, b) => a + b, 0);
    if (sum === 0) {
      // Tous les points sont déjà des centroids — break.
      break;
    }
    // Échantillonne proportionnellement aux dists.
    let r = Math.random() * sum;
    let chosenIdx = 0;
    for (let i = 0; i < vectors.length; i++) {
      r -= dists[i];
      if (r <= 0) {
        chosenIdx = i;
        break;
      }
    }
    centroids.push([...vectors[chosenIdx]]);
  }

  return centroids;
}

function euclideanSquared(a: number[], b: number[]): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    const d = a[i] - b[i];
    sum += d * d;
  }
  return sum;
}
