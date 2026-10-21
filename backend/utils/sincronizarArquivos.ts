import path from "path";
import { MODALIDADES } from "../src/modalidades";
import { ResultadosRepository } from "../src/repositories/ResultadosRepository";
import { ResultadosApiService } from "../src/services/ResultadosApiService";

/**
 * Sincroniza com a API da Caixa os arquivos de resultados de um diretório (por padrão, o atual).
 * Usado por scripts/sincronizar-producao.sh, já que a Caixa recusa requisições do servidor.
 * Imprime "ATUALIZADO" se algum arquivo mudou e sai com código 1 se alguma modalidade falhou.
 */
async function main() {
  const diretorio = process.argv[2] || ".";
  let atualizado = false;
  let falhou = false;

  for (const modalidade of Object.values(MODALIDADES)) {
    const repositorio = new ResultadosRepository(
      path.join(diretorio, path.basename(modalidade.arquivoResultados)),
      modalidade.dezenasPorJogo
    );
    const atuais = repositorio.listar();
    try {
      const sincronizados = await new ResultadosApiService(modalidade).sincronizar(atuais, (parciais) =>
        repositorio.substituir(parciais)
      );
      if (sincronizados.length !== atuais.length) {
        repositorio.substituir(sincronizados);
        atualizado = true;
      }
      console.log(`${modalidade.nome}: ${sincronizados.length} concursos (${sincronizados.length - atuais.length} novos).`);
    } catch (error) {
      falhou = true;
      console.error(`${modalidade.nome}: falha na sincronização:`, error);
    }
  }

  if (atualizado) console.log("ATUALIZADO");
  process.exit(falhou ? 1 : 0);
}

main();
