// Gera tests/fixtures/paridade_node.json rodando o SimuladorService.ts de verdade. Rode da raiz do repositório:
//   docker compose exec -T backend npx ts-node --transpile-only -e "$(cat analytics-python/tests/fixtures/gerar_paridade.ts)" > analytics-python/tests/fixtures/paridade_node.json
import { MODALIDADES } from "./src/modalidades";
import { SimuladorService } from "./src/services/SimuladorService";
// Gera a referência de paridade para analytics-python/tests: perfis e score de jogos fixos,
// a partir dos últimos 40 concursos reais de cada produto.
const saida: any = {};
for (const id of ["lotofacil", "megasena", "quina"] as const) {
  const m = MODALIDADES[id];
  const todos = require(m.arquivoResultados.replace("./", "/app/")).sort((a: any, b: any) => a.concurso - b.concurso);
  const historico = todos.slice(-40);
  const sim: any = new SimuladorService(m, 100);
  const ordenados = [...historico].sort((a: any, b: any) => b.concurso - a.concurso);
  const perfis = sim.calcularPerfis(ordenados.slice(0, 30));
  const ultimos10 = ordenados.slice(0, 10);
  // Jogos fixos: os próprios sorteios recentes e combinações determinísticas variadas.
  const jogos: number[][] = historico.slice(-5).map((r: any) => [...r.dezenas].sort((a: number, b: number) => a - b));
  for (let s = 1; s <= 15; s++) {
    const jogo = new Set<number>();
    let x = s * 7919;
    while (jogo.size < m.dezenasPorJogo) { x = (x * 1103515245 + 12345) % 2147483648; jogo.add((x % m.totalNumeros) + 1); }
    jogos.push([...jogo].sort((a, b) => a - b));
  }
  saida[id] = {
    historico,
    perfis: perfis.map((p: any) => ({ numero: p.numero, score: p.score, frequencia: p.frequencia, atraso: p.atraso })),
    jogos: jogos.map((jogo) => ({ jogo, score: sim.pontuar(jogo, perfis, ultimos10) })),
  };
}
console.log(JSON.stringify(saida));
