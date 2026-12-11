// A class defined in the module.
export class Client {
  public readonly sent: string[] = [];

  public send(message: string): void {
    this.sent.push(message);
  }
}
