// Painel anual, orçamento e investimentos. Só desenha: os cálculos ficam em core.js.
import { MESES, formatarValor, resumoAnual } from './core.js';

const $ = id => document.getElementById(id);
const CURTOS = MESES.map(m => m.slice(0, 3));

function el(tag, classe, texto) {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (texto !== undefined) e.textContent = texto;
  return e;
}

function svg(tag, atributos = {}, texto) {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(atributos)) e.setAttribute(k, v);
  if (texto !== undefined) e.textContent = texto;
  return e;
}

function passoRedondo(maximo) {
  const bruto = maximo / 4;
  const base = 10 ** Math.floor(Math.log10(bruto));
  return [1, 2, 2.5, 5, 10].map(m => m * base).find(p => p >= bruto);
}

const eixo = centavos => (centavos >= 100000 ? `${(centavos / 100000).toLocaleString('pt-BR')} mil` : String(centavos / 100));

function tabela(colunas, linhas, rodape) {
  const t = el('table');
  const linha = (celulas, tag) => {
    const tr = el('tr');
    tr.append(...celulas.map(c => el(tag, '', c)));
    return tr;
  };
  const cabeca = el('thead');
  cabeca.append(linha(colunas, 'th'));
  const corpo = el('tbody');
  corpo.append(...linhas.map(l => linha(l, 'td')));
  t.append(cabeca, corpo);
  if (rodape) {
    const pe = el('tfoot');
    pe.append(linha(rodape, 'td'));
    t.append(pe);
  }
  const caixa = el('div', 'rolagem');
  caixa.append(t);
  return caixa;
}

// Gráfico mensal de barras agrupadas ou de linhas, com um só eixo.
function grafico(titulo, series, modo) {
  const L = 760, A = 250, esq = 58, dir = 8, topo = 10, base = 26;
  const cartao = el('section', 'cartao grafico');
  cartao.append(el('h2', '', titulo));
  const legenda = el('div', 'legenda');
  legenda.append(...series.map(s => {
    const item = el('span', '', s.nome);
    const marca = svg('svg', { viewBox: '0 0 20 10', class: 'marca', 'aria-hidden': 'true' });
    marca.append(modo === 'linhas' ? svg('line', { x1: 0, y1: 5, x2: 20, y2: 5, class: `traco ${s.cor}` }) : svg('rect', { x: 4, y: 0, width: 12, height: 10, rx: 2, class: `cheio ${s.cor}` }));
    item.prepend(marca);
    return item;
  }));
  const leitura = el('p', 'leitura', 'Toque em um mês para ver os valores.');
  const desenho = svg('svg', { viewBox: `0 0 ${L} ${A}`, role: 'img', 'aria-label': titulo });
  const maximo = Math.max(1, ...series.flatMap(s => s.valores));
  const passo = passoRedondo(maximo);
  const teto = Math.ceil(maximo / passo) * passo;
  const y = v => topo + (A - topo - base) * (1 - v / teto);
  const largura = (L - esq - dir) / 12;
  for (let v = 0; v <= teto; v += passo) {
    desenho.append(svg('line', { x1: esq, y1: y(v), x2: L - dir, y2: y(v), class: 'grade' }),
      svg('text', { x: esq - 8, y: y(v) + 4, 'text-anchor': 'end' }, eixo(v)));
  }
  CURTOS.forEach((m, i) => desenho.append(svg('text', { x: esq + largura * (i + 0.5), y: A - 8, 'text-anchor': 'middle' }, m)));

  if (modo === 'linhas') {
    for (const s of series) {
      const pontos = s.valores.map((v, i) => `${esq + largura * (i + 0.5)},${y(v)}`);
      desenho.append(svg('polyline', { points: pontos.join(' '), class: `traco ${s.cor}` }));
      pontos.forEach(p => {
        const [cx, cy] = p.split(',');
        desenho.append(svg('circle', { cx, cy, r: 4, class: `ponto ${s.cor}` }));
      });
    }
  } else {
    const barra = Math.min(20, (largura - 14) / series.length);
    series.forEach((s, j) => s.valores.forEach((v, i) => {
      if (!v) return;
      const x = esq + largura * (i + 0.5) - (series.length * barra + (series.length - 1) * 2) / 2 + j * (barra + 2);
      const topoBarra = y(v), r = Math.min(4, y(0) - topoBarra);
      desenho.append(svg('path', { d: `M${x} ${y(0)}V${topoBarra + r}q0 ${-r} ${r} ${-r}h${barra - 2 * r}q${r} 0 ${r} ${r}V${y(0)}Z`, class: `cheio ${s.cor}` }));
    }));
  }

  CURTOS.forEach((_, i) => {
    const alvo = svg('rect', { x: esq + largura * i, y: topo, width: largura, height: A - topo - base, class: 'alvo' });
    const mostrar = () => {
      leitura.textContent = `${MESES[i]}: ` + series.map(s => `${s.nome} ${formatarValor(s.valores[i])}`).join(' · ');
      desenho.querySelectorAll('.alvo').forEach(a => a.classList.toggle('escolhido', a === alvo));
    };
    alvo.addEventListener('click', mostrar);
    alvo.addEventListener('pointerenter', mostrar);
    desenho.append(alvo);
  });

  const detalhes = el('details');
  detalhes.append(el('summary', '', 'Ver números'),
    tabela(['Mês', ...series.map(s => s.nome)], MESES.map((m, i) => [m, ...series.map(s => formatarValor(s.valores[i]))])));
  cartao.append(legenda, desenho, leitura, detalhes);
  return cartao;
}

function distribuicao(banco, ano) {
  const somas = new Map();
  for (const a of (banco.aportes || []).filter(a => a.ano === ano)) somas.set(a.modalidade, (somas.get(a.modalidade) || 0) + a.valor);
  const total = [...somas.values()].reduce((s, v) => s + v, 0);
  const cartao = el('section', 'cartao grafico');
  cartao.append(el('h2', '', 'Distribuição dos aportes no ano'));
  if (!total) {
    cartao.append(el('p', 'suave', 'Sem aportes neste ano.'));
    return cartao;
  }
  const ordenadas = [...somas].sort((a, b) => b[1] - a[1]);
  for (const [nome, valor] of ordenadas) {
    const parte = el('div', 'parte');
    const rotulo = el('div');
    rotulo.append(el('span', '', nome), el('span', 'valor', `${formatarValor(valor)} · ${(100 * valor / total).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`));
    const barra = svg('svg', { viewBox: '0 0 100 6', preserveAspectRatio: 'none', 'aria-hidden': 'true' });
    barra.append(svg('rect', { x: 0, y: 0, width: 100, height: 6, class: 'trilho' }), svg('rect', { x: 0, y: 0, width: 100 * valor / total, height: 6, class: 'cheio invest' }));
    parte.append(rotulo, barra);
    cartao.append(parte);
  }
  return cartao;
}

export function desenharPainel(banco, ano, responsavel) {
  const meses = resumoAnual(banco, ano, responsavel);
  const col = k => meses.map(m => m[k]);
  const tot = k => col(k).reduce((s, v) => s + v, 0);
  const investido = tot('investido');
  const receitas = tot('receitas');
  const cartoes = [
    ['Receitas no ano', formatarValor(receitas)],
    ['Despesas no ano', formatarValor(tot('despesas'))],
    ['Despesas pendentes', formatarValor(tot('pendente'))],
  ];
  if (responsavel) {
    cartoes.push(['Recebido menos pago', formatarValor(tot('saldoRealizado'))]);
  } else {
    cartoes.push(['Investido', formatarValor(investido)],
      ['Saldo após aportes', formatarValor(tot('saldoRealizado') - investido)],
      ['Receita investida', receitas ? `${(100 * investido / receitas).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%` : '—']);
  }
  $('p-cartoes').replaceChildren(...cartoes.map(([rotulo, valor]) => {
    const c = el('div', 'cartao');
    c.append(el('span', '', rotulo), el('b', '', valor));
    return c;
  }));

  const acumulado = valores => valores.map((_, i) => valores.slice(0, i + 1).reduce((s, v) => s + v, 0));
  const graficos = [
    grafico('Receitas e despesas por mês', [{ nome: 'Receitas', cor: 'receita', valores: col('receitas') }, { nome: 'Despesas', cor: 'despesa', valores: col('despesas') }], 'barras'),
    grafico('Despesas: orçado e lançado', [{ nome: 'Orçado', cor: 'plano', valores: col('orcadoDespesas') }, { nome: 'Lançado', cor: 'despesa', valores: col('despesas') }], 'barras'),
    grafico(responsavel ? 'Investimento acumulado (casa toda)' : 'Investimento acumulado', [{ nome: 'Realizado', cor: 'invest', valores: acumulado(col('investido')) }, { nome: 'Meta', cor: 'plano', valores: acumulado(col('meta')) }], 'linhas'),
    distribuicao(banco, ano),
  ];
  $('p-graficos').replaceChildren(...graficos);
}

export function desenharOrcamento(banco, ano, responsavel) {
  const blocos = [['despesa', 'Despesas planejadas'], ['receita', 'Receitas planejadas']].map(([tipo, titulo]) => {
    const itens = (banco.orcamento || []).filter(o => o.ano === ano && o.tipo === tipo && (!responsavel || o.responsavel === responsavel));
    const cartao = el('section', 'cartao');
    cartao.append(el('h2', '', titulo));
    if (!itens.length) {
      cartao.append(el('p', 'suave', 'Nada planejado neste ano.'));
      return cartao;
    }
    const total = valores => formatarValor(valores.reduce((s, v) => s + v, 0));
    const porMes = CURTOS.map((_, i) => itens.reduce((s, o) => s + o.valores[i], 0));
    cartao.append(tabela(['Item', 'Responsável', ...CURTOS, 'Total'],
      itens.map(o => [o.descricao, o.responsavel, ...o.valores.map(v => (v ? formatarValor(v) : '–')), total(o.valores)]),
      ['Total', '', ...porMes.map(formatarValor), total(porMes)]));
    return cartao;
  });
  $('o-conteudo').replaceChildren(...blocos);
}

export function desenharInvestimentos(banco, ano) {
  const aportes = (banco.aportes || []).filter(a => a.ano === ano);
  const metas = (banco.metas || []).filter(m => m.ano === ano);
  const cartao = el('section', 'cartao');
  cartao.append(el('h2', '', 'Aportes por mês'));
  if (!aportes.length && !metas.length) {
    cartao.append(el('p', 'suave', 'Sem aportes neste ano.'));
  } else {
    const modalidades = [...new Set(aportes.map(a => a.modalidade))];
    const soma = lista => lista.reduce((s, x) => s + x.valor, 0);
    const celulas = (a, m) => {
      const total = soma(a), meta = soma(m);
      return [...modalidades.map(n => formatarValor(soma(a.filter(x => x.modalidade === n)))), formatarValor(total), formatarValor(meta), formatarValor(total - meta)];
    };
    cartao.append(tabela(['Mês', ...modalidades, 'Total', 'Meta', 'Diferença'],
      MESES.map((nome, i) => [nome, ...celulas(aportes.filter(a => a.mes === i + 1), metas.filter(m => m.mes === i + 1))]),
      ['Ano', ...celulas(aportes, metas)]));
    cartao.append(el('p', 'suave', 'São só aportes. A planilha não traz o valor atual de cada aplicação, então não há rendimento nem patrimônio.'));
  }
  $('i-conteudo').replaceChildren(cartao);
}
