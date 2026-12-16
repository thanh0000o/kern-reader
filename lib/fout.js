// Een fout die we netjes aan Kern kunnen teruggeven: een vaste code voor de
// app en een zin die je aan de gebruiker kan tonen.
export class LeesFout extends Error {
  constructor(code, bericht, status = 422) {
    super(bericht);
    this.code = code;
    this.status = status;
  }
}
