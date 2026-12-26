// Tela Perguntar: respostas prontas, calculadas no próprio aparelho. Não há IA e nada é enviado.
import { MESES, formatarValor, chaveNome, lerParcela, semParcela, faltandoNoMes, ordenar } from './core.js';
import { botoesOrdem } from './painel.js';
import { icone } from './icones.js';

export const PERGUNTAS = [
  { id: 'item', grupo: 'Gastos', texto: 'Quanto gastei com um item?', figura: 'etiqueta' },
  { id: 'maiores', grupo: 'Gastos', texto: 'Quais foram os 5 maiores gastos?', figura: 'saida' },
  { id: 'variacao', grupo: 'Gastos', texto: 'O que subiu ou caiu em relação ao mês anterior?', figura: 'tendencia' },
  { id: 'falta', grupo: 'Contas', texto: 'O que falta pagar?', figura: 'relogio' },
  { id: 'parcelas', grupo: 'Contas', texto: 'Quais parcelas ainda tenho e quando terminam?', figura: 'cartao' },
  { id: 'planejado', grupo: 'Planejamento', texto: 'Onde gastei mais do que o planejado?', figura: 'alvo' },
  { id: 'sobrou', grupo: 'Planejamento', texto: 'Quanto sobrou?', figura: 'moeda' },
  { id: 'investi', grupo: 'Investimentos', texto: 'Quanto investi e quanto falta para a meta?', figura: 'cofrinho' },
  { id: 'cada', grupo: 'Casal', texto: 'Quanto cada um gastou?', figura: 'pessoas' },
];

const soma = (lista, v = x => x.valor) => lista.reduce((s, x) => s + v(x), 0);
const indice = x => x.ano * 12 + x.mes - 1;
const nomeMes = m => MESES[m - 1].toLocaleLowerCase('pt-BR');
const curto = i => `${MESES[i % 12].slice(0, 3).toLocaleLowerCase('pt-BR')}/${Math.floor(i / 12)}`;
const porcento = (parte, todo) => `${(todo ? 100 * parte / todo : 0).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

export function mesesDe(recorte) {
  const n = Number(recorte.slice(1));
  if (recorte[0] === 't') return [n * 3 - 2, n * 3 - 1, n * 3];
  if (recorte[0] === 'm') return [n];
  return [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
}

export function quando(ano, recorte) {
  if (recorte[0] === 't') return `no ${recorte.slice(1)}º trimestre de ${ano}`;
  if (recorte[0] === 'm') return `em ${nomeMes(Number(recorte.slice(1)))} de ${ano}`;
  return `em ${ano}`;
}

// Junta os lançamentos de mesmo nome (sem o número da parcela).
function porNome(lista, chave = l => chaveNome(l.descricao)) {
  const grupos = new Map();
  for (const l of lista) {
    const k = chave(l);
    const g = grupos.get(k) || { chave: k, nome: '', responsavel: l.responsavel, ultimo: -1, valor: 0, n: 0 };
    g.valor += l.valor;
    g.n += 1;
    if (indice(l) > g.ultimo) { g.ultimo = indice(l); g.nome = semParcela(l.descricao); }
    grupos.set(k, g);
  }
  return [...grupos.values()].sort((a, b) => b.valor - a.valor || a.nome.localeCompare(b.nome, 'pt-BR'));
}

function base(banco, responsavel) {
  return banco.lancamentos.filter(l => !l.excluidoEm && (!responsavel || l.responsavel === responsavel));
}

export function itensDeGasto(banco, ano, responsavel) {
  return porNome(base(banco, responsavel).filter(l => l.tipo === 'despesa' && l.ano === ano))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
    .map(({ chave, nome }) => ({ chave, nome }));
}

// Cada resposta: { destaque: { rotulo, valor }, blocos: [{ titulo, linhas: [{ nome, detalhe, valor, tom }] }], notas: [] }
// ou { vazio: 'texto' }.
export function responder(banco, id, { ano, responsavel = null, recorte = 'ano', item = '', hoje = new Date() }) {
  const meses = mesesDe(recorte);
  const meus = base(banco, responsavel);
  const noPeriodo = l => l.ano === ano && meses.includes(l.mes);
  const lancados = meus.filter(noPeriodo);
  const despesas = lancados.filter(l => l.tipo === 'despesa');
  const onde = quando(ano, recorte);
  const semGastos = { vazio: `Não há despesas lançadas ${onde}.` };
  // "n" é o número usado para ordenar quando o valor já chega escrito (com + ou −).
  const linha = (nome, valor, detalhe = '', tom = '', n = valor) => ({ nome, valor: typeof valor === 'number' ? formatarValor(valor) : valor, detalhe, tom, n });
  const resposta = (rotulo, valor, blocos = [], notas = []) =>
    ({ destaque: { rotulo, valor: formatarValor(valor) }, blocos: blocos.filter(b => b.linhas.length), notas: notas.filter(Boolean) });

  if (id === 'item') {
    const itens = itensDeGasto(banco, ano, responsavel);
    if (!itens.length) return { vazio: `Não há despesas lançadas em ${ano}.` };
    const escolhido = itens.find(i => i.chave === item) || itens.find(i => i.chave.includes('cartao')) || itens[0];
    const dele = despesas.filter(l => chaveNome(l.descricao) === escolhido.chave);
    if (!dele.length) return { item: escolhido.chave, vazio: `Nada lançado em ${escolhido.nome} ${onde}.` };
    const pagos = dele.filter(l => l.status === 'pago');
    const pendente = soma(dele.filter(l => l.status === 'pendente'));
    const porMes = [...new Set(pagos.map(l => l.mes))].map(m => ({ m, v: soma(pagos.filter(l => l.mes === m)) })).sort((a, b) => b.v - a.v);
    const linhas = [];
    if (porMes.length > 1) {
      linhas.push(linha('Média por mês', Math.round(soma(pagos) / porMes.length), `${porMes.length} meses com pagamento`),
        linha('Maior mês', porMes[0].v, nomeMes(porMes[0].m)),
        linha('Menor mês', porMes[porMes.length - 1].v, nomeMes(porMes[porMes.length - 1].m)));
    }
    if (pendente) linhas.push(linha('Ainda pendente', pendente, porMes.length > 1 ? 'Fora da média' : ''));
    return { ...resposta(`Pago em ${escolhido.nome} ${onde}`, soma(pagos), [{ titulo: '', linhas }]), item: escolhido.chave };
  }

  if (id === 'maiores') {
    if (!despesas.length) return semGastos;
    const total = soma(despesas), cinco = porNome(despesas).slice(0, 5);
    return resposta(`Os ${cinco.length} maiores ${onde}`, soma(cinco), [{ titulo: '', ordena: true, linhas: cinco.map((g, i) =>
      linha(`${i + 1}. ${g.nome}`, g.valor, `${porcento(g.valor, total)} das despesas`)) }],
    [`Total de despesas: ${formatarValor(total)}, contando pagas e pendentes.`]);
  }

  if (id === 'variacao') {
    const mes = recorte[0] === 'm' ? meses[0] : Math.max(0, ...despesas.map(l => l.mes));
    if (!mes) return semGastos;
    const agora = despesas.filter(l => l.mes === mes);
    if (!agora.length) return semGastos;
    const alvo = ano * 12 + mes - 1;
    const antes = meus.filter(l => l.tipo === 'despesa' && indice(l) === alvo - 1);
    if (!antes.length) return { vazio: `Não há despesas em ${curto(alvo - 1)} para comparar com ${curto(alvo)}.` };
    const a = new Map(porNome(agora).map(g => [g.chave, g])), b = new Map(porNome(antes).map(g => [g.chave, g]));
    const comuns = [...a.values()].filter(g => b.has(g.chave)).map(g => ({ ...g, dif: g.valor - b.get(g.chave).valor }));
    const parte = sinal => comuns.filter(g => g.dif * sinal > 0).sort((x, y) => (y.dif - x.dif) * sinal)
      .map(g => linha(g.nome, `${sinal > 0 ? '+' : '−'} ${formatarValor(Math.abs(g.dif))}`,
        `${formatarValor(b.get(g.chave).valor)} → ${formatarValor(g.valor)}`, sinal > 0 ? 'ruim' : 'bom', Math.abs(g.dif)));
    const dif = soma(agora) - soma(antes);
    return resposta(dif === 0 ? `${curto(alvo)} igual a ${curto(alvo - 1)}` : `${curto(alvo)}: ${dif > 0 ? 'a mais' : 'a menos'} que ${curto(alvo - 1)}`, Math.abs(dif), [
      { titulo: 'Subiu', ordena: true, linhas: parte(1) },
      { titulo: 'Caiu', ordena: true, linhas: parte(-1) },
      { titulo: `Só em ${curto(alvo)}`, ordena: true, linhas: [...a.values()].filter(g => !b.has(g.chave)).map(g => linha(g.nome, g.valor)) },
      { titulo: `Só em ${curto(alvo - 1)}`, ordena: true, linhas: [...b.values()].filter(g => !a.has(g.chave)).map(g => linha(g.nome, g.valor)) },
    ], [`Despesas: ${formatarValor(soma(antes))} em ${curto(alvo - 1)} e ${formatarValor(soma(agora))} em ${curto(alvo)}.`]);
  }

  if (id === 'falta') {
    const inicio = ano * 12 + meses[0] - 1;
    const abertas = meus.filter(l => l.tipo === 'despesa' && l.status === 'pendente');
    const agora = abertas.filter(noPeriodo), antigas = abertas.filter(l => indice(l) < inicio);
    const linhas = lista => [...lista].sort((x, y) => indice(x) - indice(y) || y.valor - x.valor)
      .map(l => linha(l.descricao, l.valor, `${curto(indice(l))} · ${l.responsavel}`));
    let fixas = '';
    if (recorte[0] === 'm') {
      const n = faltandoNoMes(banco, ano, meses[0]).filter(f => f.tipo === 'despesa' && (!responsavel || f.responsavel === responsavel)).length;
      if (n) fixas = `Há ${plural(n, 'conta fixa ainda não lançada', 'contas fixas ainda não lançadas')} neste mês.`;
    }
    return resposta(`A pagar ${onde}`, soma(agora), [
      { titulo: '', ordena: true, linhas: linhas(agora) },
      { titulo: 'Pendentes de antes desse período', ordena: true, linhas: linhas(antigas) },
    ], [!agora.length && !antigas.length && 'Nenhuma conta pendente.', fixas]);
  }

  if (id === 'parcelas') {
    const series = new Map();
    for (const l of meus.filter(x => x.tipo === 'despesa')) {
      const p = lerParcela(l);
      if (!p) continue;
      const k = `${l.responsavel}|${chaveNome(l.descricao)}|${p.total}`;
      series.set(k, [...(series.get(k) || []), { ...l, parcela: p }]);
    }
    const hojeIndice = hoje.getFullYear() * 12 + hoje.getMonth();
    const abertas = [...series.values()].flatMap(lista => {
      const ultima = lista.reduce((m, l) => (l.parcela.numero > m.parcela.numero ? l : m));
      const futuras = ultima.parcela.total - ultima.parcela.numero;
      const fim = indice(ultima) + futuras;
      const pendentes = lista.filter(l => l.status === 'pendente');
      // Série que já passou do fim sem nada pendente não entra.
      if (!pendentes.length && (!futuras || fim < hojeIndice)) return [];
      return [{ nome: semParcela(ultima.descricao), responsavel: ultima.responsavel, fim,
        quantas: pendentes.length + futuras, total: ultima.parcela.total, valor: soma(pendentes) + futuras * ultima.valor }];
    }).sort((x, y) => x.fim - y.fim || y.valor - x.valor);
    if (!abertas.length) return { vazio: 'Não há parcelas em aberto.' };
    return resposta('Falta pagar em parcelas', soma(abertas), [{ titulo: '', ordena: true, linhas: abertas.map(s =>
      linha(s.nome, s.valor, `${s.quantas} de ${s.total} em aberto · termina em ${curto(s.fim)} · ${s.responsavel}`)) }],
    ['Considera todos os meses, não só o período. As parcelas ainda não lançadas são estimadas pelo último valor.']);
  }

  if (id === 'planejado') {
    const orcado = (banco.orcamento || []).filter(o => o.tipo === 'despesa' && o.ano === ano && (!responsavel || o.responsavel === responsavel));
    if (!orcado.length) return { vazio: `Não há orçamento de despesas para ${ano}.` };
    // Só entram os meses que já têm lançamento: o plano de meses futuros não conta como economia.
    const usados = meses.filter(m => despesas.some(l => l.mes === m));
    if (!usados.length) return semGastos;
    const chave = x => `${x.responsavel}|${chaveNome(x.descricao)}`;
    const plano = new Map();
    for (const o of orcado) plano.set(chave(o), (plano.get(chave(o)) || 0) + usados.reduce((s, m) => s + o.valores[m - 1], 0));
    const gastos = porNome(despesas, chave);
    const acima = gastos.filter(g => plano.has(g.chave) && g.valor > plano.get(g.chave))
      .map(g => ({ ...g, dif: g.valor - plano.get(g.chave) })).sort((x, y) => y.dif - x.dif);
    const totalPlano = soma([...plano.values()], v => v), total = soma(despesas);
    const dif = total - totalPlano;
    const faixa = usados.length === 1 ? curto(ano * 12 + usados[0] - 1) : `${nomeMes(usados[0])} a ${nomeMes(usados[usados.length - 1])}`;
    return resposta(dif > 0 ? 'No total, acima do planejado' : 'No total, abaixo do planejado', Math.abs(dif), [
      { titulo: 'Passaram do planejado', ordena: true, linhas: acima.map(g => linha(g.nome, `+ ${formatarValor(g.dif)}`,
        `Planejado ${formatarValor(plano.get(g.chave))}, gasto ${formatarValor(g.valor)} · ${g.responsavel}`, 'ruim', g.dif)) },
      { titulo: 'Gastos sem planejamento', ordena: true, linhas: gastos.filter(g => !plano.has(g.chave)).map(g => linha(g.nome, g.valor, g.responsavel)) },
    ], [`Meses comparados: ${faixa}. Planejado ${formatarValor(totalPlano)}, lançado ${formatarValor(total)}.`,
      'O item precisa ter o mesmo nome no orçamento e nos lançamentos.']);
  }

  if (id === 'sobrou') {
    if (!lancados.length) return { vazio: `Não há lançamentos ${onde}.` };
    const de = (lista, tipo) => soma(lista.filter(l => l.tipo === tipo));
    const receitas = de(lancados, 'receita'), gastos = de(lancados, 'despesa');
    const pagos = lancados.filter(l => l.status === 'pago');
    const sinal = v => `${v < 0 ? '− ' : ''}${formatarValor(Math.abs(v))}`;
    const usados = meses.filter(m => lancados.some(l => l.mes === m));
    return resposta(receitas >= gastos ? `Sobrou ${onde}` : `Faltou ${onde}`, Math.abs(receitas - gastos), [
      { titulo: '', linhas: [linha('Receitas', receitas), linha('Despesas', gastos),
        linha('Saldo já realizado', sinal(de(pagos, 'receita') - de(pagos, 'despesa')), 'Só o que foi pago e recebido')] },
      { titulo: 'Mês a mês', linhas: usados.length < 2 ? [] : usados.map(m => {
        const doMes = lancados.filter(l => l.mes === m);
        const saldo = de(doMes, 'receita') - de(doMes, 'despesa');
        return linha(MESES[m - 1], sinal(saldo), '', saldo < 0 ? 'ruim' : '');
      }) },
    ], ['Conta o que está lançado, inclusive pendentes.']);
  }

  if (id === 'investi') {
    const aportes = (banco.aportes || []).filter(noPeriodo);
    const meta = soma((banco.metas || []).filter(noPeriodo));
    const investido = soma(aportes);
    if (!aportes.length && !meta) return { vazio: `Não há aportes nem meta ${onde}.` };
    const tipos = new Map();
    for (const a of aportes) tipos.set(a.modalidade, (tipos.get(a.modalidade) || 0) + a.valor);
    const resumo = meta ? [linha('Meta', meta), investido >= meta
      ? linha('Acima da meta', investido - meta, porcento(investido, meta), 'bom')
      : linha('Falta para a meta', meta - investido, `${porcento(investido, meta)} alcançado`)] : [];
    return resposta(`Investido ${onde}`, investido, [
      { titulo: '', linhas: resumo },
      { titulo: 'Por tipo', ordena: true, linhas: [...tipos].sort((x, y) => y[1] - x[1]).map(([t, v]) => linha(t, v, porcento(v, investido))) },
    ], [!meta && 'Não há meta para esse período.', responsavel && 'Os investimentos não têm responsável: este é o total.']);
  }

  if (id === 'cada') {
    const todos = banco.lancamentos.filter(l => !l.excluidoEm && noPeriodo(l));
    const gastos = todos.filter(l => l.tipo === 'despesa');
    if (!gastos.length) return semGastos;
    const total = soma(gastos);
    return resposta(`Despesas dos dois ${onde}`, total, [
      { titulo: '', linhas: banco.responsaveis.map(n => {
        const dele = gastos.filter(l => l.responsavel === n);
        const pendente = soma(dele.filter(l => l.status === 'pendente'));
        return linha(n, soma(dele), `${porcento(soma(dele), total)}${pendente ? ` · ${formatarValor(pendente)} pendente` : ''}`);
      }) },
      { titulo: 'Receitas de cada um', linhas: banco.responsaveis.map(n => linha(n, soma(todos.filter(l => l.tipo === 'receita' && l.responsavel === n)))) },
    ], [responsavel && 'Esta pergunta sempre mostra os dois.']);
  }

  return { vazio: 'Pergunta desconhecida.' };
}

// ---------- Tela ----------

function el(tag, classe, texto) {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (texto !== undefined) e.textContent = texto;
  return e;
}

// "estado" guarda só qual pergunta está aberta e o item escolhido.
export function desenharPerguntar(banco, ano, responsavel, recorte, estado) {
  const caixa = document.getElementById('q-conteudo');
  const redesenhar = () => desenharPerguntar(banco, ano, responsavel, recorte, estado);
  const blocos = [el('p', 'suave dica', 'Escolha quem, o período e o ano no alto. Depois toque na pergunta.')];
  let cartao = null, grupo = null;
  for (const p of PERGUNTAS) {
    if (p.grupo !== grupo) {
      grupo = p.grupo;
      cartao = el('section', 'cartao perguntas');
      cartao.append(el('h2', '', grupo));
      blocos.push(cartao);
    }
    const aberta = estado.aberta === p.id;
    const botao = el('button', 'pergunta');
    botao.type = 'button';
    botao.id = `q-${p.id}`;
    botao.setAttribute('aria-expanded', String(aberta));
    botao.append(icone(p.figura), el('span', '', p.texto), icone('baixo', 'ico seta'));
    botao.addEventListener('click', () => {
      estado.aberta = aberta ? null : p.id;
      redesenhar();
      const novo = document.getElementById(`q-${p.id}`);
      novo.focus({ preventScroll: true });
      if (!aberta) novo.parentElement.querySelector('.resposta').scrollIntoView({ block: 'nearest' });
    });
    cartao.append(botao);
    if (!aberta) continue;

    const r = responder(banco, p.id, { ano, responsavel, recorte, item: estado.item });
    const area = el('div', 'resposta');
    if (p.id === 'item' && r.item) {
      const rotulo = el('label', '', 'Item');
      const lista = el('select');
      lista.id = 'q-item-lista';
      lista.append(...itensDeGasto(banco, ano, responsavel).map(i => new Option(i.nome, i.chave)));
      lista.value = r.item;
      lista.addEventListener('change', () => { estado.item = lista.value; redesenhar(); });
      rotulo.append(lista);
      area.append(rotulo);
    }
    area.append(el('p', 'quem', `${p.id === 'cada' ? 'Os dois' : responsavel || 'Os dois'} · ${p.id === 'parcelas' ? 'todos os meses' : quando(ano, recorte).replace(/^(em|no) /, '')}`));
    if (r.vazio) {
      area.append(el('p', 'nada', r.vazio));
    } else {
      area.append(el('p', 'destaque-rotulo', r.destaque.rotulo), el('p', 'destaque-valor', r.destaque.valor));
      if (r.blocos.some(b => b.ordena && b.linhas.length > 1)) {
        // Tocar de novo no botão escolhido volta à ordem original da resposta.
        area.append(botoesOrdem(estado.ordem, nova => { estado.ordem = estado.ordem === nova ? '' : nova; redesenhar(); }));
      }
      for (const b of r.blocos) {
        if (b.titulo) area.append(el('h3', '', b.titulo));
        const ul = el('ul');
        const linhas = b.ordena ? ordenar(b.linhas, estado.ordem, l => l.nome.replace(/^\d+\. /, ''), l => l.n) : b.linhas;
        ul.append(...linhas.map(l => {
          const li = el('li');
          const texto = el('span', 'nome', l.nome);
          if (l.detalhe) texto.append(el('small', '', l.detalhe));
          li.append(texto, el('span', `valor ${l.tom}`, l.valor));
          return li;
        }));
        area.append(ul);
      }
      area.append(...r.notas.map(n => el('p', 'suave', n)));
    }
    cartao.append(area);
  }
  caixa.replaceChildren(...blocos);
}
