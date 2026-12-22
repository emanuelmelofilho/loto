// frontend/src/components/laboratorio/Resultados.tsx
import React, { useState } from 'react';
import { Aviso } from '../ui';
import { Histograma, HistoricoOtimizacao, Intervalos } from './Graficos';
import { intervalo, numero, pValor, porcentagem, reais, sinal, umEm } from './formatos';

// ------------------------------------------------------------------ peças comuns

const Bloco = ({ titulo, descricao, children }: { titulo: string; descricao?: React.ReactNode; children: React.ReactNode }) => (
  <section className="cartao p-5 animate-surgir">
    <h3 className="text-sm font-semibold text-slate-900">{titulo}</h3>
    {descricao && <p className="mt-0.5 text-xs text-slate-500">{descricao}</p>}
    <div className="mt-4">{children}</div>
  </section>
);

const Numero = ({ titulo, valor, detalhe }: { titulo: string; valor: React.ReactNode; detalhe?: React.ReactNode }) => (
  <div className="cartao p-4">
    <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">{titulo}</p>
    <p className="mt-1 text-2xl font-bold tracking-tight tabular-nums text-slate-900">{valor}</p>
    {detalhe && <p className="mt-0.5 text-xs text-slate-500">{detalhe}</p>}
  </div>
);

const Grade = ({ children }: { children: React.ReactNode }) => (
  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">{children}</div>
);

const Tabela = ({ cabecalho, linhas, alinhar }: { cabecalho: string[]; linhas: React.ReactNode[][]; alinhar?: ('e' | 'd')[] }) => (
  <div className="overflow-x-auto">
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b border-slate-100 text-left text-[11px] uppercase tracking-wide text-slate-500">
          {cabecalho.map((c, i) => (
            <th key={c} className={`whitespace-nowrap px-3 py-2 font-medium ${alinhar?.[i] === 'd' ? 'text-right' : ''}`}>{c}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {linhas.map((linha, i) => (
          <tr key={i} className="border-b border-slate-50">
            {linha.map((celula, j) => (
              <td key={j} className={`whitespace-nowrap px-3 py-2 tabular-nums text-slate-700 ${alinhar?.[j] === 'd' ? 'text-right' : ''}`}>{celula}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

const Selo = ({ sim, texto }: { sim: boolean; texto?: [string, string] }) => (
  <span className={`selo ${sim ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-600'}`}>
    {sim ? (texto?.[0] ?? 'significativo') : (texto?.[1] ?? 'não significativo')}
  </span>
);

type Comparacao = { comparacao: string; pValor: number | null; pHolm: number | null; qBH: number | null; significativoBruto: boolean; significativo: boolean };

const TabelaComparacoes = ({ comparacoes }: { comparacoes: Comparacao[] }) => (
  <Bloco
    titulo="Correção para múltiplos testes"
    descricao="Quanto mais comparações, maior a chance de alguma dar 'significativa' por acaso. Holm controla a chance de qualquer falso positivo; Benjamini-Hochberg (q) controla a proporção deles. O veredito usa Holm a 5%."
  >
    <Tabela
      cabecalho={['Comparação', 'p bruto', 'p Holm', 'q BH', 'Veredito']}
      alinhar={['e', 'd', 'd', 'd', 'e']}
      linhas={comparacoes.map((c) => [
        c.comparacao,
        pValor(c.pValor),
        pValor(c.pHolm),
        pValor(c.qBH),
        <span className="flex flex-wrap gap-1">
          <Selo sim={c.significativo} />
          {c.significativoBruto && !c.significativo && <span className="selo bg-slate-100 text-slate-500">só no p bruto</span>}
        </span>,
      ])}
    />
  </Bloco>
);

const Conclusao = ({ texto }: { texto: string }) => <Aviso tipo="info">{texto}</Aviso>;

// ------------------------------------------------------------------ frequências e Bayes

export const ResultadoFrequencias = ({ r }: { r: any }) => {
  const [ordem, setOrdem] = useState<'dezena' | 'bf' | 'p'>('dezena');
  const u = r.uniformidade, b = r.bayesiano, c = r.consecutivos;
  const linhas = b.dezenas.map((d: any, i: number) => ({ ...d, p: u.pValoresDezenas[i], holm: u.pHolm[i], bh: u.qBH[i], z: u.z[i] }));
  const ordenadas = [...linhas].sort((a, z) =>
    ordem === 'bf' ? a.log10FatorBayesJusto - z.log10FatorBayesJusto : ordem === 'p' ? a.p - z.p : a.dezena - z.dezena
  );

  return (
    <div className="space-y-4">
      <p className="text-xs text-slate-500">Concursos {r.primeiroConcurso} a {r.ultimoConcurso} ({u.concursos} sorteios).</p>
      <Grade>
        <Numero titulo="Uniformidade (qui-quadrado)" valor={`p = ${pValor(u.pValor)}`} detalhe={`χ² corrigido ${numero(u.estatistica, 1)} com ${u.grausLiberdade} g.l.`} />
        <Numero titulo="Fora do IC de 95%" valor={`${b.resumo.foraDoIntervalo} dezenas`} detalhe={`~${numero(b.resumo.foraEsperadoPorAcaso, 1)} esperadas só por acaso`} />
        <Numero titulo="Fator de Bayes" valor={`${b.resumo.evidenciaSorteioJusto} · ${b.resumo.evidenciaTaxaPropria}`} detalhe={`a favor do sorteio justo · de taxa própria (${b.resumo.inconclusivas} inconclusivas)`} />
        <Numero titulo="Repetições entre concursos" valor={`p = ${pValor(c.pValor)}`} detalhe={`média ${numero(c.mediaObservada, 2)} repetidas (esperado ${numero(c.mediaEsperada, 2)})`} />
      </Grade>

      <Bloco
        titulo="Taxa de saída de cada dezena (posteriori bayesiana)"
        descricao={`Ponto: média da posteriori. Barra: intervalo de credibilidade de 95%. Linha tracejada: taxa do sorteio justo (${porcentagem(b.taxaJusta)}). Barras cheias não contêm a taxa justa. Priori equivalente a ${numero(b.forcaPriori, 0)} concursos.`}
      >
        <Intervalos
          referencia={{ valor: b.taxaJusta, rotulo: 'sorteio justo' }}
          formatar={(v) => porcentagem(v)}
          itens={linhas.map((d: any) => ({
            rotulo: String(d.dezena).padStart(2, '0'),
            centro: d.mediaPosteriori,
            baixo: d.ic95[0],
            alto: d.ic95[1],
            destaque: !d.contemJusto,
            detalhe: (
              <>
                Dezena <b>{String(d.dezena).padStart(2, '0')}</b>: {d.saidas} saídas ({porcentagem(d.taxaObservada)}) · IC {porcentagem(d.ic95[0])} a {porcentagem(d.ic95[1])}
              </>
            ),
          }))}
        />
      </Bloco>

      <Bloco titulo="Tabela por dezena" descricao="p: teste binomial exato contra a taxa justa, por dezena. log₁₀ BF > 0,5 favorece o sorteio justo; < −0,5 favorece taxa própria.">
        <div className="mb-3 flex gap-2 text-xs">
          {([['dezena', 'Por dezena'], ['p', 'Menor p'], ['bf', 'Mais evidência de taxa própria']] as const).map(([valor, rotulo]) => (
            <button key={valor} type="button" onClick={() => setOrdem(valor)} className={`rounded-lg px-2.5 py-1 font-medium ${ordem === valor ? 'bg-marca-50 text-marca-700' : 'text-slate-500 hover:bg-slate-100'}`}>
              {rotulo}
            </button>
          ))}
        </div>
        <Tabela
          cabecalho={['Dezena', 'Saídas', 'Taxa', 'z', 'p', 'p Holm', 'q BH', 'Posteriori', 'IC 95%', 'P(acima do justo)', 'log₁₀ BF', 'P(mais frequente)']}
          alinhar={['e', 'd', 'd', 'd', 'd', 'd', 'd', 'd', 'd', 'd', 'd', 'd']}
          linhas={ordenadas.map((d: any) => [
            <b>{String(d.dezena).padStart(2, '0')}</b>,
            d.saidas,
            porcentagem(d.taxaObservada, 2),
            sinal(d.z, 2),
            pValor(d.p),
            <span className={d.holm < 0.05 ? 'font-semibold text-amber-700' : ''}>{pValor(d.holm)}</span>,
            pValor(d.bh),
            porcentagem(d.mediaPosteriori, 2),
            `${porcentagem(d.ic95[0], 2)} a ${porcentagem(d.ic95[1], 2)}`,
            porcentagem(d.probAcimaDoJusto),
            sinal(d.log10FatorBayesJusto, 2),
            porcentagem(d.probSerAMaisFrequente),
          ])}
        />
      </Bloco>
    </div>
  );
};

// ------------------------------------------------------------------ backtest

const Financeiro = ({ f }: { f: any }) => (
  <Tabela
    cabecalho={['', 'Apostas', 'Custo', 'Prêmios', 'Líquido', 'Devolvido']}
    alinhar={['e', 'd', 'd', 'd', 'd', 'd']}
    linhas={[
      ['Gerador', f.gerador.apostas, reais(f.gerador.custo), reais(f.gerador.premios), reais(f.gerador.liquido), porcentagem(f.gerador.retornoPercentual)],
      ['Aleatório', f.aleatorio.apostas, reais(f.aleatorio.custo), reais(f.aleatorio.premios), reais(f.aleatorio.liquido), porcentagem(f.aleatorio.retornoPercentual)],
      ['Esperado (matemático)', f.gerador.apostas, reais(f.gerador.custo), reais(f.gerador.custo + f.esperado.liquidoTotal), reais(f.esperado.liquidoTotal), porcentagem(f.esperado.percentualDevolvido)],
    ]}
  />
);

export const ResultadoBacktest = ({ r }: { r: any }) => {
  const t = r.testes;
  const mc = r.monteCarlo;
  return (
    <div className="space-y-4">
      <p className="text-xs text-slate-500">
        Concursos {r.primeiroConcurso} a {r.ultimoConcurso} · {r.jogosPorConcurso} jogos por concurso · {r.sementes} sementes · {numero(r.parametros.candidatos, 0)} candidatos por geração
      </p>
      <Conclusao texto={r.conclusao} />
      <Grade>
        <Numero titulo="Acertos por jogo" valor={numero(r.gerador.mediaAcertos, 3)} detalhe={`esperado ${numero(r.referencia.mediaAcertos, 3)} · aleatório ${numero(r.aleatorio.mediaAcertos, 3)}`} />
        <Numero titulo="Diferença vs. esperado" valor={sinal(t.acertosVsEsperado.diferencaMedia)} detalhe={`IC 95%: ${intervalo(t.acertosVsEsperado.ic95Bootstrap)}`} />
        <Numero titulo="Jogos premiados" valor={porcentagem(r.gerador.taxaPremiados, 2)} detalhe={`esperado ${porcentagem(r.referencia.taxaPremiados, 2)}`} />
        <Numero titulo="Monte Carlo" valor={`p = ${pValor(mc.acertos.pValor)}`} detalhe={`real no percentil ${porcentagem(mc.acertos.percentilObservado, 0)} de ${numero(mc.simulacoes, 0)} sorteios simulados`} />
      </Grade>

      <Bloco
        titulo="Teste de Monte Carlo: os mesmos jogos contra sorteios simulados"
        descricao="Mantém exatamente os jogos que o gerador produziu e troca o sorteio real de cada concurso por sorteios aleatórios. Se o gerador não antecipa nada, o resultado real cai no meio dessa distribuição."
      >
        <Histograma
          barras={mc.acertos.histograma}
          marcador={{ valor: mc.acertos.observado, rotulo: `real ${numero(mc.acertos.observado, 3)}` }}
          referencia={{ valor: mc.acertos.esperado, rotulo: 'esperado' }}
          formatar={(v) => numero(v, 3)}
          rotuloEixo="média de acertos por jogo"
        />
      </Bloco>

      <TabelaComparacoes comparacoes={r.comparacoes} />

      <div className="grid gap-4 lg:grid-cols-2">
        <Bloco titulo="Por janela de tempo" descricao="O período dividido em blocos consecutivos. Uma vantagem real apareceria em todos, não só em um.">
          <Tabela
            cabecalho={['Concursos', 'Acertos', 'Diferença', 'IC 95%', 'p']}
            alinhar={['e', 'd', 'd', 'd', 'd']}
            linhas={r.janelas.map((j: any) => [`${j.primeiroConcurso}–${j.ultimoConcurso}`, numero(j.mediaAcertos, 3), sinal(j.diferencaMedia), intervalo(j.ic95Bootstrap), pValor(j.pValorT)])}
          />
        </Bloco>
        <Bloco titulo="Por semente aleatória" descricao="O gerador tem sorteios internos. Sementes diferentes mostram quanto do resultado é sorte do próprio gerador.">
          <Tabela
            cabecalho={['Semente', 'Acertos', 'Diferença', 'IC 95%', 'p', 'Líquido']}
            alinhar={['e', 'd', 'd', 'd', 'd', 'd']}
            linhas={r.porSemente.map((s: any) => [s.indice + 1, numero(s.mediaAcertos, 3), sinal(s.diferencaMedia), intervalo(s.ic95), pValor(s.pValor), reais(s.financeiro.liquido)])}
          />
        </Bloco>
      </div>

      <Bloco
        titulo="Retorno financeiro simulado"
        descricao={`Lucro líquido médio por concurso jogando a carteira: ${reais(r.financeiro.liquidoPorConcurso.media)} (IC 95%: ${reais(r.financeiro.liquidoPorConcurso.ic95[0])} a ${reais(r.financeiro.liquidoPorConcurso.ic95[1])}). Faixas por rateio usam os valores informados.`}
      >
        <Financeiro f={r.financeiro} />
      </Bloco>

      <Bloco titulo="Distribuição de acertos" descricao="Total de jogos em cada pontuação, somando todas as sementes.">
        <Tabela
          cabecalho={['Acertos', 'Gerador', 'Aleatório']}
          alinhar={['e', 'd', 'd']}
          linhas={Object.keys(r.gerador.distribuicao)
            .map(Number)
            .filter((k) => r.gerador.distribuicao[k] || r.aleatorio.distribuicao[k])
            .reverse()
            .map((k) => [k, r.gerador.distribuicao[k].toLocaleString('pt-BR'), (r.aleatorio.distribuicao[k] ?? 0).toLocaleString('pt-BR')])}
        />
      </Bloco>
    </div>
  );
};

// ------------------------------------------------------------------ otimização

const pesos = (p: any) => `${porcentagem(p.pesoFrequencia, 0)} / ${porcentagem(p.pesoTendencia, 0)} / ${porcentagem(p.pesoAtraso, 0)}`;

export const ResultadoOtimizacao = ({ r }: { r: any }) => {
  const e = r.escolhido, p = r.producao, per = r.periodos;
  return (
    <div className="space-y-4">
      <p className="text-xs text-slate-500">
        Treino {per.treino.primeiroConcurso}–{per.treino.ultimoConcurso} ({per.treino.concursos}) · validação {per.validacao.primeiroConcurso}–{per.validacao.ultimoConcurso} ({per.validacao.concursos}) · teste {per.teste.primeiroConcurso}–{per.teste.ultimoConcurso} ({per.teste.concursos}) · {r.configuracao.tentativas} tentativas em {numero(r.configuracao.segundos, 0)} s
      </p>
      <Conclusao texto={r.conclusao} />
      <Grade>
        <Numero titulo="Excesso no treino" valor={sinal(e.excessoTreino)} detalhe="acerto/jogo acima do esperado, onde a busca otimizou" />
        <Numero titulo="Excesso na validação" valor={sinal(e.excessoValidacao)} detalhe="onde o finalista foi escolhido" />
        <Numero titulo="Excesso no teste" valor={sinal(e.excessoTeste)} detalhe={`produção: ${sinal(p.excessoTeste)}`} />
        <Numero titulo="Otimismo" valor={sinal(e.otimismo)} detalhe="treino − teste: o ganho que era sobreajuste" />
      </Grade>

      <Bloco titulo="Busca do Optuna (treino)" descricao="Excesso de acertos por jogo em cada tentativa, no conjunto de treino. A primeira tentativa é a configuração de produção.">
        <HistoricoOtimizacao referencia={0} pontos={r.historico.map((h: any) => ({ tentativa: h.tentativa, valor: h.excessoTreino, melhor: h.melhorAteAqui }))} />
      </Bloco>

      <div className="grid gap-4 lg:grid-cols-2">
        <Bloco titulo="Parâmetros" descricao="Pesos: frequência / tendência / atraso.">
          <Tabela
            cabecalho={['', 'Pesos', 'Janela perfis', 'Janela base']}
            alinhar={['e', 'd', 'd', 'd']}
            linhas={[
              [`Otimizado (tentativa ${e.tentativa + 1})`, pesos(e), e.janelaPerfis, e.janelaBase],
              ['Produção', pesos(p), p.janelaPerfis, p.janelaBase],
            ]}
          />
        </Bloco>
        <Bloco titulo="Finalistas" descricao="Os melhores do treino, reavaliados na validação. Fica o melhor da validação.">
          <Tabela
            cabecalho={['Tentativa', 'Pesos', 'Treino', 'Validação']}
            alinhar={['e', 'd', 'd', 'd']}
            linhas={r.finalistas.map((f: any) => [f.tentativa + 1, pesos(f), sinal(f.excessoTreino), sinal(f.excessoValidacao)])}
          />
        </Bloco>
      </div>

      <Bloco titulo="Teste (concursos nunca vistos pela busca)" descricao="Diferença média por concurso, com IC de 95% por bootstrap.">
        <Tabela
          cabecalho={['Comparação', 'Diferença', 'IC 95%', 'p (t)', 'p (Wilcoxon)']}
          alinhar={['e', 'd', 'd', 'd', 'd']}
          linhas={[
            ['Otimizado vs. esperado', r.testes.otimizadoVsEsperado],
            ['Produção vs. esperado', r.testes.producaoVsEsperado],
            ['Otimizado vs. produção', r.testes.otimizadoVsProducao],
          ].map(([nome, t]: any) => [nome, sinal(t.diferencaMedia), intervalo(t.ic95Bootstrap), pValor(t.pValorT), pValor(t.pValorWilcoxon)])}
        />
      </Bloco>

      <TabelaComparacoes comparacoes={r.comparacoes} />
    </div>
  );
};

// ------------------------------------------------------------------ Monte Carlo financeiro

export const ResultadoMonteCarlo = ({ r }: { r: any }) => (
  <div className="space-y-4">
    <p className="text-xs text-slate-500">
      {numero(r.simulacoes, 0)} simulações de {r.concursos} concursos com {r.jogosPorConcurso} aposta(s) mínima(s) de {reais(r.precoAposta)} · jogos independentes, sorteio justo
    </p>
    <Grade>
      <Numero titulo="Custo total" valor={reais(r.custoTotal)} detalhe={`${r.apostas.toLocaleString('pt-BR')} apostas`} />
      <Numero titulo="Líquido esperado" valor={reais(r.liquidoEsperado)} detalhe={`mediana simulada ${reais(r.percentis.p50)}`} />
      <Numero titulo="Chance de terminar no lucro" valor={porcentagem(r.probLucro, 2)} detalhe={`perder tudo: ${porcentagem(r.probPerderTudo, 1)}`} />
      <Numero titulo="Ganhar a faixa principal" valor={porcentagem(r.probMaiorFaixaExata, 4)} detalhe={umEm(r.probMaiorFaixaExata)} />
    </Grade>

    <Bloco
      titulo="Distribuição do resultado líquido"
      descricao={`Cortada no percentil 99, para a cauda dos prêmios grandes não esmagar o resto.${r.histograma[r.histograma.length - 1].fim < 0 ? ' Nenhuma simulação nessa faixa chega ao empate (R$ 0).' : ''}`}
    >
      <Histograma
        barras={r.histograma}
        referencia={{ valor: r.liquidoEsperado, rotulo: 'esperado' }}
        marcador={r.histograma[r.histograma.length - 1].fim >= 0 ? { valor: 0, rotulo: 'empate' } : undefined}
        formatar={reais}
        rotuloEixo="resultado líquido"
      />
    </Bloco>

    <div className="grid gap-4 lg:grid-cols-2">
      <Bloco titulo="Percentis do resultado líquido">
        <Tabela
          cabecalho={['Percentil', 'Todos os prêmios', ...(r.soPremiosFixos ? ['Só prêmios fixos'] : [])]}
          alinhar={['e', 'd', 'd']}
          linhas={Object.keys(r.percentis).map((k) => [k.replace('p', ''), reais(r.percentis[k]), ...(r.soPremiosFixos ? [reais(r.soPremiosFixos.percentis[k])] : [])])}
        />
      </Bloco>
      <Bloco titulo="Prêmios usados" descricao={r.soPremiosFixos ? `Faixas ${r.soPremiosFixos.faixas.join(', ')} têm prêmio fixo; as demais são por rateio e usam os valores informados.` : 'Todas as faixas são por rateio: valores informados (estimativas).'}>
        <Tabela
          cabecalho={['Acertos', 'Prêmio']}
          alinhar={['e', 'd']}
          linhas={Object.entries(r.premios).map(([k, v]: any) => [k, reais(v)])}
        />
        {r.soPremiosFixos && (
          <p className="mt-3 text-xs text-slate-500">
            Só com os prêmios fixos: líquido médio {reais(r.soPremiosFixos.liquidoMedio)}, chance de lucro {porcentagem(r.soPremiosFixos.probLucro, 2)}.
          </p>
        )}
      </Bloco>
    </div>
  </div>
);
