// An optional class field.
// Its type says it may be absent, and every reader checks.
export class Server {
  public port?: number;

  public listen(port: number): void {
    this.port = port;
  }
}
