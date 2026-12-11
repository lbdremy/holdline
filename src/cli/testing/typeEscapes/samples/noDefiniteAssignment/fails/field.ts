// A class field declared with `!`.
export class Server {
  public port!: number;

  public listen(port: number): void {
    this.port = port;
  }
}
