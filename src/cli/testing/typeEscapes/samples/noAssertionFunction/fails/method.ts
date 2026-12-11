// A method asserting `this`.
export class Connection {
  public readonly socket: string | undefined;

  public constructor(socket?: string) {
    this.socket = socket;
  }

  public check(): asserts this {
    if (this.socket === undefined) {
      throw new Error("The connection is closed.");
    }
  }
}
