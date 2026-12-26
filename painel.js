// Painel anual, orçamento e investimentos. Só desenha: os cálculos ficam em core.js.
import { MESES, formatarValor, resumoAnual, observacoes, ORDENS, ordenar } from './core.js';
import { icone, iconeDe, iconeDoAporte } from './icones.js';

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
    tr.append(...celulas.map(c => {
      if (!(c instanceof Node)) return el(tag, '', c);
      const celula = el(tag);
      celula.append(c);
      return celula;
    }));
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
function grafico(titulo, series, modo, inicial, dentro = () => true) {
  const L = 760, A = 250, esq = 58, dir = 8, topo = 10, base = 26;
  const cartao = el('section', 'cartao grafico');
  const cabeca = el('div', 'cartao-topo');
  cabeca.append(el('h2', '', titulo));
  const legenda = el('div', 'legenda');
  legenda.append(...series.map(s => {
    const item = el('span', '', s.nome);
    const marca = svg('svg', { viewBox: '0 0 20 10', class: 'marca', 'aria-hidden': 'true' });
    marca.append(modo === 'linhas' ? svg('line', { x1: 0, y1: 5, x2: 20, y2: 5, class: `traco ${s.cor}` }) : svg('rect', { x: 4, y: 0, width: 12, height: 10, rx: 2, class: `cheio ${s.cor}` }));
    item.prepend(marca);
    return item;
  }));
  cabeca.append(legenda);
  const leitura = el('p', 'leitura');
  const desenho = svg('svg', { viewBox: `0 0 ${L} ${A}`, role: 'img', 'aria-label': titulo });
  const maximo = Math.max(10000, ...series.flatMap(s => s.valores));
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
      pontos.forEach((p, i) => {
        const [cx, cy] = p.split(',');
        desenho.append(svg('circle', { cx, cy, r: 4, class: `ponto ${s.cor}${dentro(i) ? '' : ' fora'}` }));
      });
    }
  } else {
    const barra = Math.min(20, (largura - 14) / series.length);
    series.forEach((s, j) => s.valores.forEach((v, i) => {
      if (!v) return;
      const x = esq + largura * (i + 0.5) - (series.length * barra + (series.length - 1) * 2) / 2 + j * (barra + 2);
      const topoBarra = y(v), r = Math.min(4, y(0) - topoBarra);
      desenho.append(svg('path', { d: `M${x} ${y(0)}V${topoBarra + r}q0 ${-r} ${r} ${-r}h${barra - 2 * r}q${r} 0 ${r} ${r}V${y(0)}Z`, class: `cheio ${s.cor}${dentro(i) ? '' : ' fora'}` }));
    }));
  }

  const alvos = svg('g');
  desenho.prepend(alvos);
  CURTOS.forEach((_, i) => {
    const alvo = svg('rect', { x: esq + largura * i, y: topo, width: largura, height: A - topo - base, rx: 8, class: 'alvo' });
    const mostrar = () => {
      leitura.replaceChildren(el('strong', '', MESES[i]), ...series.map(s => {
        const item = el('span', 'lido', `${s.nome} `);
        item.append(el('b', '', formatarValor(s.valores[i])));
        return item;
      }));
      desenho.querySelectorAll('.alvo').forEach(a => a.classList.toggle('escolhido', a === alvo));
    };
    alvo.addEventListener('click', mostrar);
    alvo.addEventListener('pointerenter', mostrar);
    alvos.append(alvo);
    if (i === inicial) mostrar();
  });

  const detalhes = el('details');
  detalhes.append(el('summary', '', 'Ver números do ano'),
    tabela(['Mês', ...series.map(s => s.nome)], MESES.map((m, i) => [m, ...series.map(s => formatarValor(s.valores[i]))])));
  cartao.append(cabeca, leitura, desenho, detalhes);
  return cartao;
}

// Rosca dos aportes por tipo. A cor acompanha o tipo: os três maiores do histórico têm cor própria.
function distribuicao(banco, ano, p) {
  const porTipo = lista => lista.reduce((m, a) => m.set(a.modalidade, (m.get(a.modalidade) || 0) + a.valor), new Map());
  const todos = banco.aportes || [];
  const somas = porTipo(todos.filter(a => a.ano === ano && p.dentro(a.mes - 1)));
  const total = [...somas.values()].reduce((s, v) => s + v, 0);
  const cartao = el('section', 'cartao grafico');
  cartao.append(el('h2', '', 'Aportes por tipo de investimento'));
  if (!total) {
    cartao.append(el('p', 'suave', `Sem aportes ${p.no}.`));
    return cartao;
  }
  const principais = [...porTipo(todos)].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([nome]) => nome);
  const fatias = principais.map((nome, i) => ({ nome, valor: somas.get(nome) || 0, cor: `c${i + 1}` }));
  const resto = [...somas].filter(([nome]) => !principais.includes(nome)).sort((a, b) => b[1] - a[1]);
  if (resto.length) {
    fatias.push({ nome: resto.length === 1 ? resto[0][0] : 'Outros', valor: resto.reduce((s, [, v]) => s + v, 0), cor: 'c0',
      itens: resto.length > 1 ? resto.map(([nome, v]) => `${nome}: ${formatarValor(v)}`) : [] });
  }
  const visiveis = fatias.filter(f => f.valor > 0).sort((a, b) => b.valor - a.valor);
  const pct = v => `${(100 * v / total).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;

  const raio = 82, volta = 2 * Math.PI * raio, folga = visiveis.length > 1 ? 2 : 0;
  const desenho = svg('svg', { viewBox: '0 0 200 200', class: 'rosca', role: 'img', 'aria-label': 'Aportes por tipo de investimento' });
  const cima = svg('text', { x: 100, y: 98, 'text-anchor': 'middle', class: 'centro-valor' });
  const baixo = svg('text', { x: 100, y: 118, 'text-anchor': 'middle', class: 'centro-rotulo' });
  const arcos = [], itens = [];
  let escolhida = null;
  const escolher = f => {
    escolhida = f === escolhida ? null : f;
    cima.textContent = escolhida ? pct(escolhida.valor) : formatarValor(total);
    baixo.textContent = escolhida ? escolhida.nome : `investido ${p.no}`;
    visiveis.forEach((x, i) => {
      arcos[i].classList.toggle('apagado', !!escolhida && x !== escolhida);
      itens[i].setAttribute('aria-pressed', String(x === escolhida));
    });
  };
  let inicio = 0;
  const legenda = el('div', 'fatias');
  visiveis.forEach(f => {
    const parte = volta * f.valor / total;
    const traco = Math.max(1, parte - folga);
    const arco = svg('circle', { cx: 100, cy: 100, r: raio, class: `arco ${f.cor}`, 'stroke-dasharray': `${traco} ${volta - traco}`,
      'stroke-dashoffset': -inicio, transform: 'rotate(-90 100 100)' });
    inicio += parte;
    arco.addEventListener('click', () => escolher(f));
    arcos.push(arco);
    desenho.append(arco);

    const item = el('button', 'fatia');
    item.type = 'button';
    const marca = svg('svg', { viewBox: '0 0 12 12', class: 'bolinha', 'aria-hidden': 'true' });
    marca.append(svg('circle', { cx: 6, cy: 6, r: 6, class: f.cor }));
    const texto = el('span', 'nome', f.nome);
    texto.append(el('small', '', formatarValor(f.valor)), ...(f.itens || []).map(t => el('small', '', t)));
    item.append(marca, texto, el('span', 'valor', pct(f.valor)));
    item.addEventListener('click', () => escolher(f));
    itens.push(item);
    legenda.append(item);
  });
  desenho.append(cima, baixo);
  escolher(null);
  const corpo = el('div', 'rosca-corpo');
  corpo.append(desenho, legenda);
  cartao.append(corpo);
  return cartao;
}

// Período escolhido: quais meses entram e como chamar o período nos textos.
function periodoDe(recorte) {
  const n = Number(recorte.slice(1));
  if (recorte[0] === 't') return { dentro: i => Math.floor(i / 3) === n - 1, no: `no ${n}º trimestre`, das: 'do trimestre' };
  if (recorte[0] === 'm') return { dentro: i => i === n - 1, no: `em ${MESES[n - 1].toLocaleLowerCase('pt-BR')}`, das: 'do mês' };
  return { dentro: () => true, no: 'no ano', das: 'do ano' };
}

export function desenharPainel(banco, ano, responsavel, recorte = 'ano') {
  const meses = resumoAnual(banco, ano, responsavel);
  const col = k => meses.map(m => m[k]);
  const p = periodoDe(recorte);
  const tot = k => col(k).reduce((s, v, i) => (p.dentro(i) ? s + v : s), 0);
  const investido = tot('investido');
  const receitas = tot('receitas');
  const porcento = (parte, todo) => `${(100 * parte / todo).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;
  const cartao = (rotulo, figura, valor, real, referencia, plano, semPlano, alertaAcima) => ({
    rotulo, figura, valor,
    apoio: plano ? [referencia, porcento(real, plano)] : [semPlano],
    fracao: plano ? Math.min(1, real / plano) : 0,
    acima: !!alertaAcima && !!plano && real > plano,
  });
  const despesas = tot('despesas');
  const cartoes = [
    cartao(`Receitas ${p.no}`, 'entrada', receitas, receitas, `Planejado ${formatarValor(tot('orcadoReceitas'))}`, tot('orcadoReceitas'), `Sem planejado ${p.no}`),
    cartao(`Despesas ${p.no}`, 'saida', despesas, despesas, `Planejado ${formatarValor(tot('orcadoDespesas'))}`, tot('orcadoDespesas'), `Sem planejado ${p.no}`, true),
    // Não existe valor planejado para pendências: a referência é o total de despesas.
    cartao('Despesas pendentes', 'relogio', tot('pendente'), tot('pendente'), `Das despesas ${p.das}`, despesas, `Sem despesas ${p.no}`),
  ];
  if (!responsavel) cartoes.push(cartao('Investido', 'cofrinho', investido, investido, `Meta ${formatarValor(tot('meta'))}`, tot('meta'), `Sem meta ${p.no}`));
  $('p-cartoes').className = `resumo painel n${cartoes.length}`;
  $('p-cartoes').replaceChildren(...cartoes.map(k => {
    const c = el('div', `cartao indicador${k.acima ? ' acima' : ''}`);
    const topo = el('div', 'ind-topo');
    const figura = el('span', 'ind-icone');
    figura.append(icone(k.figura));
    topo.append(figura, el('span', 'ind-rotulo', k.rotulo));
    const barra = svg('svg', { class: 'progresso', 'aria-hidden': 'true' });
    barra.append(svg('rect', { class: 'fundo', width: '100%', height: '100%', rx: 3 }));
    if (k.fracao) barra.append(svg('rect', { class: 'feito', width: `${Math.max(2, 100 * k.fracao)}%`, height: '100%', rx: 3 }));
    const rodape = el('small');
    rodape.append(...k.apoio.map(t => el('span', '', t)));
    if (k.acima) rodape.lastChild.prepend(icone('alerta'));
    c.append(topo, el('b', '', formatarValor(k.valor)), barra, rodape);
    return c;
  }));

  // Mês das observações: o atual; em outro ano, o último que tem despesa.
  const hoje = new Date();
  // Em um trimestre ou mês, vale o último mês do período (até o atual) que tem despesa.
  const doPeriodo = meses.map((_, i) => i + 1).filter(m => p.dentro(m - 1));
  const ate = ano === hoje.getFullYear() ? hoje.getMonth() + 1 : 12;
  const comDespesa = doPeriodo.filter(m => m <= ate && meses[m - 1].despesas);
  const mesObs = recorte === 'ano' && ano === hoje.getFullYear() ? hoje.getMonth() + 1
    : comDespesa[comDespesa.length - 1] || doPeriodo[0];
  const destaque = el('section', 'cartao destaque');
  const lista = el('ul');
  lista.append(...observacoes(banco, ano, mesObs, responsavel).map(f => {
    const li = el('li');
    const figura = /gastando mais/.test(f) ? 'sobe' : /gastando menos/.test(f) ? 'desce' : /^A pagar/.test(f) ? 'relogio'
      : /conta/.test(f) ? 'calendario' : /^Maior/.test(f) ? 'alvo' : 'info';
    li.append(icone(figura), el('span', '', f));
    return li;
  }));
  const tituloObs = el('h2', '', `Observações de ${MESES[mesObs - 1].toLocaleLowerCase('pt-BR')}`);
  tituloObs.prepend(icone('lampada'));
  destaque.append(tituloObs, lista);

  const acumulado = valores => valores.map((_, i) => valores.slice(0, i + 1).reduce((s, v) => s + v, 0));
  const inicial = mesObs - 1;
  const graficos = [
    grafico('Receitas e despesas por mês', [{ nome: 'Receitas', cor: 'receita', valores: col('receitas') }, { nome: 'Despesas', cor: 'despesa', valores: col('despesas') }], 'barras', inicial, p.dentro),
    grafico('Despesas: orçado e lançado', [{ nome: 'Orçado', cor: 'plano', valores: col('orcadoDespesas') }, { nome: 'Lançado', cor: 'despesa', valores: col('despesas') }], 'barras', inicial, p.dentro),
    grafico(responsavel ? 'Investimento acumulado (casa toda)' : 'Investimento acumulado', [{ nome: 'Realizado', cor: 'invest', valores: acumulado(col('investido')) }, { nome: 'Meta', cor: 'plano', valores: acumulado(col('meta')) }], 'linhas', inicial, p.dentro),
    distribuicao(banco, ano, p),
  ];
  $('p-graficos').replaceChildren(...graficos, destaque);
}

function botao(texto, classe, aoTocar, figura) {
  const b = el('button', classe, texto);
  b.type = 'button';
  if (figura) b.prepend(icone(figura));
  b.addEventListener('click', aoTocar);
  return b;
}

// Faixa de resumo: rótulo e valor lado a lado.
function quadro(itens) {
  const q = el('div', `quadro ${itens.length === 3 ? 'tres' : ''}`);
  q.append(...itens.map(([rotulo, figura, valor]) => {
    const d = el('div');
    const r = el('span', 'rotulo', rotulo);
    r.prepend(icone(figura));
    d.append(r, el('b', '', valor));
    return d;
  }));
  return q;
}

function figuraCom(nome, classe) {
  const f = el('span', `categoria ${classe}`);
  f.append(icone(nome));
  return f;
}

function vazio(figura, texto) {
  const p = el('p', 'vazio', texto);
  p.prepend(icone(figura));
  return p;
}

export function botoesOrdem(atual, escolher) {
  const grupo = el('div', 'segmentos ordem');
  grupo.setAttribute('role', 'group');
  grupo.setAttribute('aria-label', 'Ordenar');
  grupo.append(...ORDENS.map(([valor, rotulo]) => {
    const b = el('button', '', rotulo);
    b.type = 'button';
    b.setAttribute('aria-pressed', String(valor === atual));
    b.addEventListener('click', () => escolher(valor));
    return b;
  }));
  return grupo;
}

export function desenharOrcamento(banco, ano, responsavel, acoes) {
  const doAno = (banco.orcamento || []).filter(o => o.ano === ano && (!responsavel || o.responsavel === responsavel));
  const somaDe = tipo => doAno.filter(o => o.tipo === tipo).reduce((s, o) => s + o.valores.reduce((a, v) => a + v, 0), 0);
  const receitas = somaDe('receita'), despesas = somaDe('despesa');
  const topo = el('div', 'acoes-topo');
  topo.append(botao('Novo item', 'principal', () => acoes.abrir(), 'mais'));
  const anterior = Math.max(0, ...(banco.orcamento || []).filter(o => o.ano < ano).map(o => o.ano));
  if (!(banco.orcamento || []).some(o => o.ano === ano) && anterior) topo.append(botao(`Copiar orçamento de ${anterior}`, '', () => acoes.copiar(anterior, ano), 'calendario'));
  if (doAno.length) {
    const nome = responsavel ? `Apagar ${ano} de ${responsavel}` : `Apagar orçamento de ${ano}`;
    topo.append(botao(nome, 'perigo', () => acoes.apagar(ano, responsavel, doAno.length), 'lixo'));
  }
  const resumo = quadro([['Receitas planejadas', 'entrada', formatarValor(receitas)], ['Despesas planejadas', 'saida', formatarValor(despesas)],
    ['Saldo planejado', 'alvo', formatarValor(receitas - despesas)]]);
  const blocos = [['despesa', 'Despesas planejadas'], ['receita', 'Receitas planejadas']].map(([tipo, titulo]) => {
    const itens = ordenar(doAno.filter(o => o.tipo === tipo), acoes.ordem, o => o.descricao, o => o.valores.reduce((s, v) => s + v, 0));
    const cartao = el('section', 'cartao');
    cartao.append(el('h2', '', `${titulo} em ${ano}`));
    if (!itens.length) {
      cartao.append(vazio('calendario', 'Nada planejado neste ano.'));
      return cartao;
    }
    const total = valores => formatarValor(valores.reduce((s, v) => s + v, 0));
    const porMes = CURTOS.map((_, i) => itens.reduce((s, o) => s + o.valores[i], 0));
    const nome = o => {
      const b = botao('', 'editar', () => acoes.abrir(o));
      const texto = el('span', 'nome', o.descricao);
      texto.append(el('small', '', o.responsavel));
      b.append(figuraCom(iconeDe(o.descricao, o.tipo), o.tipo), texto);
      return b;
    };
    cartao.append(tabela(['Item', 'Total no ano', ...CURTOS],
      itens.map(o => [nome(o), total(o.valores), ...o.valores.map(v => (v ? formatarValor(v) : '–'))]),
      ['Total', total(porMes), ...porMes.map(formatarValor)]));
    return cartao;
  });
  const ordem = doAno.length > 1 ? [botoesOrdem(acoes.ordem, acoes.ordenar)] : [];
  $('o-conteudo').replaceChildren(topo, resumo, ...ordem, ...blocos);
}

export function desenharInvestimentos(banco, ano, acoes) {
  const aportes = (banco.aportes || []).filter(a => a.ano === ano).sort((a, b) => b.mes - a.mes);
  const metas = (banco.metas || []).filter(m => m.ano === ano);
  const soma = lista => lista.reduce((s, x) => s + x.valor, 0);
  const aplicado = soma(aportes), meta = soma(metas);
  const topo = el('div', 'acoes-topo');
  topo.append(botao('Novo aporte', 'principal', () => acoes.abrir(), 'mais'), botao(`Meta de ${ano}`, '', () => acoes.metas(), 'alvo'));
  const resumo = quadro([['Aportado no ano', 'cofrinho', formatarValor(aplicado)], ['Meta do ano', 'alvo', meta ? formatarValor(meta) : 'Sem meta'],
    [meta && aplicado >= meta ? 'Acima da meta' : 'Falta para a meta', 'tendencia', meta ? formatarValor(Math.abs(meta - aplicado)) : '–']]);
  const cartao = el('section', 'cartao');
  cartao.append(el('h2', '', `Aportes por mês em ${ano}`));
  if (!aportes.length && !metas.length) {
    cartao.append(vazio('cofrinho', 'Sem aportes neste ano.'));
  } else {
    const modalidades = [...new Set(aportes.map(a => a.modalidade))];
    const celulas = (a, m) => {
      const total = soma(a), alvo = soma(m);
      return [formatarValor(total), formatarValor(alvo), formatarValor(total - alvo), ...modalidades.map(n => formatarValor(soma(a.filter(x => x.modalidade === n))))];
    };
    cartao.append(tabela(['Mês', 'Total', 'Meta', 'Diferença', ...modalidades],
      MESES.map((nome, i) => [nome, ...celulas(aportes.filter(a => a.mes === i + 1), metas.filter(m => m.mes === i + 1))]),
      ['Ano', ...celulas(aportes, metas)]));
  }
  cartao.append(el('p', 'suave', 'Esta versão registra só os aportes. Valor atual e rendimento ainda não entram.'));
  const registros = el('section', 'cartao');
  registros.append(el('h2', '', 'Aportes lançados'));
  if (!aportes.length) registros.append(vazio('cofrinho', 'Nenhum ainda. Toque em Novo aporte.'));
  registros.append(...aportes.map(a => {
    const linha = botao('', 'aporte', () => acoes.abrir(a));
    const nome = el('span', 'nome', a.modalidade);
    nome.append(el('small', '', `${MESES[a.mes - 1]}${a.instituicao ? ` · ${a.instituicao}` : ''}`));
    linha.append(figuraCom(iconeDoAporte(a.modalidade), 'invest'), nome, el('span', 'valor', formatarValor(a.valor)));
    return linha;
  }));
  $('i-conteudo').replaceChildren(topo, resumo, cartao, registros);
}
