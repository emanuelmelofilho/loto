import fs from "fs";
import { IdModalidade, MODALIDADES, MODALIDADE_PADRAO, ehIdModalidade } from "../modalidades";
import { DesempenhoJogoAcompanhado, JogoAcompanhado } from "../types/JogoAcompanhado";
import { ResultadoConcurso } from "../types/ResultadoConcurso";

const modalidadeDo = (jogo: JogoAcompanhado): IdModalidade => jogo.modalidade ?? MODALIDADE_PADRAO;

export class JogosAcompanhadosRepository {
  constructor(private readonly filePath: string) {}

  listar(): JogoAcompanhado[] {
    if (!fs.existsSync(this.filePath)) return [];

    try {
      const dados = JSON.parse(fs.readFileSync(this.filePath, "utf-8"));
      if (!Array.isArray(dados)) return [];
      return dados.filter((jogo) => this.ehJogoValido(jogo));
    } catch (error) {
      console.error("Erro ao ler jogos acompanhados:", error);
      return [];
    }
  }

  salvar(jogos: JogoAcompanhado[]): void {
    fs.writeFileSync(this.filePath, JSON.stringify(jogos, null, 2));
  }

  listarDoUsuario(usuarioId: string, modalidade: IdModalidade): JogoAcompanhado[] {
    return this.listar().filter((jogo) => jogo.usuarioId === usuarioId && modalidadeDo(jogo) === modalidade);
  }

  adicionar(
    usuarioId: string,
    modalidade: IdModalidade,
    combinacoes: number[][],
    concursoBase: number,
    origem?: string
  ): JogoAcompanhado[] {
    const atuais = this.listar();
    const existentes = new Set(
      atuais
        .filter((jogo) => jogo.usuarioId === usuarioId && modalidadeDo(jogo) === modalidade)
        .map((jogo) => `${jogo.concursoBase}:${jogo.combinacao.join(",")}`)
    );
    // Os ids da Lotofácil não têm prefixo para continuar batendo com os jogos já salvos.
    const prefixo = modalidade === MODALIDADE_PADRAO ? "" : `${modalidade}-`;
    const novos = combinacoes
      .map((combinacao) => [...new Set(combinacao)].sort((a, b) => a - b))
      .filter((combinacao) => combinacao.length === MODALIDADES[modalidade].dezenasPorJogo)
      .filter((combinacao) => !existentes.has(`${concursoBase}:${combinacao.join(",")}`))
      .map((combinacao) => ({
        id: `${prefixo}${concursoBase}-${combinacao.join("-")}`,
        usuarioId,
        ...(modalidade === MODALIDADE_PADRAO ? {} : { modalidade }),
        combinacao,
        concursoBase,
        concursoAlvo: concursoBase + 1,
        criadoEm: new Date().toISOString(),
        ...(origem ? { origem } : {}),
      }));

    const resultado = [...atuais, ...novos];
    this.salvar(resultado);
    return novos;
  }

  remover(usuarioId: string, id: string): boolean {
    const atuais = this.listar();
    const restantes = atuais.filter((jogo) => !(jogo.id === id && jogo.usuarioId === usuarioId));
    if (restantes.length === atuais.length) return false;
    this.salvar(restantes);
    return true;
  }

  removerDoUsuario(usuarioId: string): void {
    const atuais = this.listar();
    const restantes = atuais.filter((jogo) => jogo.usuarioId !== usuarioId);
    if (restantes.length !== atuais.length) this.salvar(restantes);
  }

  atribuirSemDono(usuarioId: string): number {
    const atuais = this.listar();
    const semDono = atuais.filter((jogo) => !jogo.usuarioId).length;
    if (semDono === 0) return 0;
    this.salvar(atuais.map((jogo) => (jogo.usuarioId ? jogo : { ...jogo, usuarioId })));
    return semDono;
  }

  comDesempenho(
    usuarioId: string,
    modalidade: IdModalidade,
    resultados: ResultadoConcurso[]
  ): DesempenhoJogoAcompanhado[] {
    const porConcurso = new Map(resultados.map((resultado) => [resultado.concurso, resultado]));
    return this.listarDoUsuario(usuarioId, modalidade).map((jogo) => {
      const resultadoAlvo = porConcurso.get(jogo.concursoAlvo);
      const acertos = resultadoAlvo
        ? jogo.combinacao.filter((numero) => resultadoAlvo.dezenas.includes(numero)).length
        : null;
      const dezenasAcertadas = resultadoAlvo
        ? jogo.combinacao.filter((numero) => resultadoAlvo.dezenas.includes(numero))
        : [];
      return {
        ...jogo,
        status: acertos === null ? "aguardando" : "avaliado",
        acertos,
        dezenasAcertadas,
      };
    });
  }

  private ehJogoValido(jogo: any): jogo is JogoAcompanhado {
    const modalidade = jogo?.modalidade ?? MODALIDADE_PADRAO;
    return (
      typeof jogo?.id === "string" &&
      ehIdModalidade(modalidade) &&
      Array.isArray(jogo.combinacao) &&
      jogo.combinacao.length === MODALIDADES[modalidade].dezenasPorJogo &&
      typeof jogo.concursoBase === "number" &&
      typeof jogo.concursoAlvo === "number" &&
      typeof jogo.criadoEm === "string"
    );
  }
}
