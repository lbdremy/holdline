// A method returning `this is T`.
export interface Circle {
  readonly kind: "circle";
  readonly radius: number;
}

export interface Square {
  readonly kind: "square";
  readonly side: number;
}

export interface Round {
  readonly shape: Circle;
}

export class Figure {
  public readonly shape: Circle | Square;

  public constructor(shape: Circle | Square) {
    this.shape = shape;
  }

  public isRound(): this is Round {
    return this.shape.kind === "circle";
  }
}
