// X runs east, Z runs south, and height is measured in tiles above the clearing.
export type Vertex = [x: number, height: number, z: number];
type RingPoint = [x: number, z: number];

/**
 * A low-poly model as a list of coloured faces in world space. The 3D view turns `raw`
 * into vertex-coloured geometry. Closed solids use clockwise rings as seen from above.
 */
export class Mesh {
  /** Unlit faces in world space. */
  readonly raw: { vertices: Vertex[]; color: number; shedSnow?: number }[] = [];
  /** Textured foliage cards in world space, drawn apart from the faces. */
  readonly cards: Card[] = [];
  /** Moves every vertex into place, such as turning a model about the vertical axis. */
  place?: (vertex: Vertex) => Vertex;

  face(color: number, local: Vertex[]) {
    this.raw.push({ vertices: this.place ? local.map(this.place) : local, color });
  }

  /**
   * A foliage card: a strip along `spine`, `widths[i]` across at each point in the `across`
   * direction, showing one picture of the foliage atlas from root to tip. Its light comes
   * from `centre` outwards, as if the crown were one soft volume.
   */
  card(
    picture: FoliagePicture,
    color: number,
    spine: Vertex[],
    across: Vertex,
    widths: number[],
    centre: Vertex,
  ) {
    const p = (v: Vertex) => (this.place ? this.place(v) : v);
    const left: Vertex[] = [],
      right: Vertex[] = [];
    for (const [i, s] of spine.entries()) {
      const h = widths[i] / 2;
      left.push(p([s[0] - across[0] * h, s[1] - across[1] * h, s[2] - across[2] * h]));
      right.push(p([s[0] + across[0] * h, s[1] + across[1] * h, s[2] + across[2] * h]));
    }
    this.cards.push({ picture, color, left, right, centre: p(centre) });
  }

  private solid(color: number, bottom: Vertex[], top: Vertex[]) {
    this.face(color, top);
    for (let i = 0; i < bottom.length; i++) {
      const j = (i + 1) % bottom.length;
      this.face(color, [bottom[i], bottom[j], top[j], top[i]]);
    }
  }

  box(
    color: number,
    x: number,
    z: number,
    base: number,
    width: number,
    depth: number,
    height: number,
  ) {
    const ring: RingPoint[] = [
      [x, z],
      [x + width, z],
      [x + width, z + depth],
      [x, z + depth],
    ];
    this.solid(
      color,
      ring.map(([x, z]) => [x, base, z]),
      ring.map(([x, z]) => [x, base + height, z]),
    );
  }

  round(
    color: number,
    x: number,
    z: number,
    base: number,
    lower: number,
    upper: number,
    height: number,
    sides = 8,
    rotation = 0,
  ) {
    const ring: RingPoint[] = Array.from({ length: sides }, (_, i) => {
      const angle = rotation + (i * 2 * Math.PI) / sides;
      return [Math.cos(angle), Math.sin(angle)];
    });
    this.solid(
      color,
      ring.map(([dx, dz]) => [x + lower * dx, base, z + lower * dz]),
      ring.map(([dx, dz]) => [x + upper * dx, base + height, z + upper * dz]),
    );
  }
}

/** The pictures in the foliage atlas: a pine bough and a cluster of leaves. */
export type FoliagePicture = "needles" | "leaves";
export interface Card {
  picture: FoliagePicture;
  color: number;
  /** The card's two edges from root to tip. */
  left: Vertex[];
  right: Vertex[];
  centre: Vertex;
}
