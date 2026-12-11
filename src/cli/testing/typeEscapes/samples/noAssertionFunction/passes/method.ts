// A method returning what it checked.
export class Connection {
  public readonly socket: string | undefined;

  public constructor(socket?: string) {
    this.socket = socket;
  }

  public check(): string {
    if (this.socket === undefined) {
      throw new Error("The connection is closed.");
    }
    return this.socket;
  }
}
