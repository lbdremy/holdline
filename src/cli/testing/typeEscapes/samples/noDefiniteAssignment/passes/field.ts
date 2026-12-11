// A class field set in the constructor.
export class Server {
  public port: number;

  public constructor(port: number) {
    this.port = port;
  }

  public listen(port: number): void {
    this.port = port;
  }
}
