import crypto from "crypto";
import fs from "fs";

const TAMANHO_HASH = 64;
const VALIDADE_TOKEN_SEGUNDOS = 7 * 24 * 60 * 60;

export type TokenPayload = { sub: string; exp: number };

export class AuthService {
  private readonly segredo: string;

  constructor(caminhoSegredo: string) {
    this.segredo = process.env.JWT_SECRET || this.carregarOuCriarSegredo(caminhoSegredo);
  }

  gerarHashSenha(senha: string): string {
    const salt = crypto.randomBytes(16).toString("hex");
    const hash = crypto.scryptSync(senha, salt, TAMANHO_HASH).toString("hex");
    return `scrypt:${salt}:${hash}`;
  }

  verificarSenha(senha: string, armazenado: string): boolean {
    const [algoritmo, salt, hash] = armazenado.split(":");
    if (algoritmo !== "scrypt" || !salt || !hash) return false;

    const esperado = Buffer.from(hash, "hex");
    if (esperado.length === 0) return false;
    const calculado = crypto.scryptSync(senha, salt, esperado.length);
    return crypto.timingSafeEqual(calculado, esperado);
  }

  gerarToken(usuarioId: string): string {
    const cabecalho = this.codificar({ alg: "HS256", typ: "JWT" });
    const payload = this.codificar({
      sub: usuarioId,
      exp: Math.floor(Date.now() / 1000) + VALIDADE_TOKEN_SEGUNDOS,
    });
    return `${cabecalho}.${payload}.${this.assinar(`${cabecalho}.${payload}`)}`;
  }

  verificarToken(token: string): TokenPayload | null {
    const [cabecalho, payload, assinatura, ...resto] = token.split(".");
    if (!cabecalho || !payload || !assinatura || resto.length > 0) return null;

    const esperada = Buffer.from(this.assinar(`${cabecalho}.${payload}`));
    const recebida = Buffer.from(assinatura);
    if (esperada.length !== recebida.length || !crypto.timingSafeEqual(esperada, recebida)) return null;

    try {
      const dados = JSON.parse(Buffer.from(payload, "base64url").toString("utf-8"));
      if (typeof dados?.sub !== "string" || typeof dados?.exp !== "number") return null;
      if (dados.exp < Math.floor(Date.now() / 1000)) return null;
      return dados;
    } catch {
      return null;
    }
  }

  private codificar(dados: object): string {
    return Buffer.from(JSON.stringify(dados)).toString("base64url");
  }

  private assinar(conteudo: string): string {
    return crypto.createHmac("sha256", this.segredo).update(conteudo).digest("base64url");
  }

  private carregarOuCriarSegredo(caminho: string): string {
    if (fs.existsSync(caminho)) return fs.readFileSync(caminho, "utf-8").trim();

    const segredo = crypto.randomBytes(48).toString("hex");
    fs.writeFileSync(caminho, segredo, { mode: 0o600 });
    return segredo;
  }
}
