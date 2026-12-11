// A method narrowing a union by its discriminant.
export interface Circle {
  readonly kind: "circle";
  readonly radius: number;
}

export interface Square {
  readonly kind: "square";
  readonly side: number;
}

export class Figure {
  public readonly shape: Circle | Square;

  public constructor(shape: Circle | Square) {
    this.shape = shape;
  }

  public radius(): number | undefined {
    return this.shape.kind === "circle" ? this.shape.radius : undefined;
  }
}
