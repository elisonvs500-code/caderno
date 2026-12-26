import {
  VERSAO, MESES, bancoVazio, lerValor, formatarValor, hojeISO, salvarLancamento, marcarExclusao,
  limparLixeira, renomearResponsaveis, doMes, totais, novaSessao, cifrar, abrir,
  temDemonstracao, apagarDemonstracao, assumirDemonstracao, sugerirFixas, definirFixas, ehFixa, ligarFixa, faltandoNoMes, lancarFixa, chaveFixa,
  paraRepetir, repetirLancamentos, MODALIDADES, salvarOrcamento, excluirOrcamento, copiarOrcamento, apagarOrcamento, ordenar, salvarAporte, excluirAporte, definirMetas, ligarResponsaveis, importarDemonstracao, anosComDados,
} from './core.js';
import { desenharPainel, desenharOrcamento, desenharInvestimentos, botoesOrdem } from './painel.js';
import { desenharPerguntar } from './perguntas.js';
import { icone, iconeDe } from './icones.js';

const $ = id => document.getElementById(id);
const MINUTOS_PARA_BLOQUEAR = 5;

document.querySelectorAll('[data-icone]').forEach(e => e.prepend(icone(e.dataset.icone)));

// Controle segmentado (como no iPad) no lugar de uma lista suspensa curta. A lista continua guardando o valor.
function segmentar(lista, rotulo) {
  const grupo = document.createElement('div');
  grupo.className = 'segmentos';
  grupo.setAttribute('role', 'group');
  grupo.setAttribute('aria-label', rotulo);
  lista.after(grupo);
  lista.hidden = true;
  const atualizar = () => grupo.replaceChildren(...[...lista.options].map(o => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = o.text;
    b.dataset.valor = o.value;
    b.setAttribute('aria-pressed', String(o.value === lista.value));
    b.addEventListener('click', () => {
      lista.value = o.value;
      atualizar();
      lista.dispatchEvent(new Event('change', { bubbles: true }));
    });
    return b;
  }));
  return atualizar;
}
const segFiltro = segmentar($('v-responsavel'), 'Responsável');
const segTipo = segmentar($('f-tipo'), 'Tipo');
const segStatus = segmentar($('f-status'), 'Status');
const segTipoOrcamento = segmentar($('m-tipo'), 'Tipo');
const segLista = segmentar($('l-responsavel'), 'Filtrar por responsável');
segmentar($('l-tipo'), 'Filtrar por tipo')();
segmentar($('l-status'), 'Filtrar por status')();
for (const campo of ['responsavel', 'tipo', 'status']) {
  $(`l-${campo}`).addEventListener('change', () => { naLista[campo] = $(`l-${campo}`).value; desenhar(); });
}

function opcoesDePeriodo() {
  const grupo = (nome, itens) => {
    const g = document.createElement('optgroup');
    g.label = nome;
    g.append(...itens);
    return g;
  };
  return [new Option('Ano todo', 'ano'),
    grupo('Trimestre', [1, 2, 3, 4].map(n => new Option(`${n}º trimestre`, `t${n}`))),
    grupo('Mês', MESES.map((nome, i) => new Option(nome, `m${i + 1}`)))];
}
$('v-periodo').replaceChildren(...opcoesDePeriodo());
$('v-periodo').addEventListener('change', () => { recorte = $('v-periodo').value; desenhar(); });

let banco = null;     // só existe em memória enquanto o app está desbloqueado
let sessao = null;    // chave de cifragem em memória
let editando = null;
let abaAtual = 'painel';
let anoVisao = new Date().getFullYear();
let filtro = '';      // responsável escolhido no painel e no orçamento
let recorte = 'ano';  // período do painel: 'ano', 't1' a 't4' ou 'm1' a 'm12'
const naLista = { responsavel: '', tipo: '', status: '' };   // filtros dos lançamentos
const consulta = { aberta: null, item: '', ordem: '' };   // pergunta aberta na tela Perguntar
let ordem = 'az';     // ordem das listas em Lançamentos e Orçamento
try { ordem = localStorage.getItem('financas-ordem') || 'az'; } catch { /* sem armazenamento: A–Z */ }
function escolherOrdem(nova) {
  ordem = nova;
  try { localStorage.setItem('financas-ordem', nova); } catch { /* vale só enquanto o app estiver aberto */ }
  desenhar();
}
let periodo = { ano: new Date().getFullYear(), mes: new Date().getMonth() + 1 };
let ultimoUso = Date.now();
let saiuEm = null;

// ---------- Armazenamento ----------

function abrirIDB() {
  return new Promise((ok, falha) => {
    const p = indexedDB.open('financas', 1);
    p.onupgradeneeded = () => p.result.createObjectStore('cofre');
    p.onsuccess = () => ok(p.result);
    p.onerror = () => falha(p.error);
  });
}

async function lerCofre() {
  const db = await abrirIDB();
  return new Promise((ok, falha) => {
    const p = db.transaction('cofre').objectStore('cofre').get('atual');
    p.onsuccess = () => { db.close(); ok(p.result || null); };
    p.onerror = () => { db.close(); falha(p.error); };
  });
}

// Grava o novo cofre e mantém a versão anterior como cópia, na mesma transação.
async function gravarCofre(envelope) {
  const db = await abrirIDB();
  return new Promise((ok, falha) => {
    const t = db.transaction('cofre', 'readwrite');
    const loja = t.objectStore('cofre');
    const p = loja.get('atual');
    p.onsuccess = () => {
      if (p.result) loja.put(p.result, 'anterior');
      loja.put(envelope, 'atual');
    };
    t.oncomplete = () => { db.close(); ok(); };
    t.onerror = t.onabort = () => { db.close(); falha(t.error); };
  });
}

async function apagarCofre() {
  const db = await abrirIDB();
  return new Promise((ok, falha) => {
    const t = db.transaction('cofre', 'readwrite');
    t.objectStore('cofre').clear();
    t.oncomplete = () => { db.close(); ok(); };
    t.onerror = t.onabort = () => { db.close(); falha(t.error); };
  });
}

// Uma gravação por vez. A tela só muda depois que o dado foi gravado.
let fila = Promise.resolve();
function alterar(mudanca) {
  const tarefa = fila.then(async () => {
    if (!banco) throw new Error('O app está bloqueado.');
    const novo = mudanca(banco);
    const s = sessao;
    await gravarCofre(await cifrar(s, novo));
    if (sessao === s) { banco = novo; desenhar(); }
  });
  fila = tarefa.catch(() => {});
  return tarefa;
}

// ---------- Telas ----------

function mostrar(tela) {
  for (const id of ['tela-inicio', 'tela-bloqueio', 'tela-app']) $(id).hidden = id !== tela;
}

let relogio;
function avisar(texto) {
  $('mensagem').textContent = texto;
  $('mensagem').hidden = false;
  clearTimeout(relogio);
  relogio = setTimeout(() => { $('mensagem').hidden = true; }, 4000);
}

function instalado() {
  return navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
}

function el(tag, classe, texto) {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (texto !== undefined) e.textContent = texto;
  return e;
}

function diasSemBackup() {
  return banco.ultimoBackup ? Math.floor((Date.now() - Date.parse(banco.ultimoBackup)) / 86400000) : null;
}

function desenhar() {
  if (!banco) return;
  desenharVisoes();
  if (!banco.responsaveis.includes(naLista.responsavel)) naLista.responsavel = '';
  $('l-responsavel').replaceChildren(new Option('Todos', ''), ...banco.responsaveis.map(n => new Option(n, n)));
  $('l-responsavel').value = naLista.responsavel;
  segLista();
  const daPessoa = doMes(banco, periodo.ano, periodo.mes).filter(l => !naLista.responsavel || l.responsavel === naLista.responsavel);
  const lista = ordenar(daPessoa.filter(l => (!naLista.tipo || l.tipo === naLista.tipo) && (!naLista.status || l.status === naLista.status)),
    ordem, l => l.descricao, l => l.valor);
  $('l-ordem').replaceChildren(...(lista.length > 1 ? [botoesOrdem(ordem, escolherOrdem)] : []));
  // O resumo acompanha o responsável; tipo e status filtram só a lista.
  const t = totais(daPessoa);
  $('mes-atual').textContent = `${MESES[periodo.mes - 1]} de ${periodo.ano}`;
  $('t-receitas').textContent = formatarValor(t.receitas);
  $('t-despesas').textContent = formatarValor(t.despesas);
  $('t-pendente').textContent = formatarValor(t.pendente);
  $('t-realizado').textContent = formatarValor(t.saldoRealizado);
  $('t-previsto').textContent = formatarValor(t.saldoPrevisto);
  $('vazio').hidden = lista.length > 0;
  $('vazio').lastChild.textContent = daPessoa.length ? 'Nenhum lançamento com esses filtros.' : 'Nenhum lançamento neste mês. Toque em Novo para começar.';
  desenharFixas();
  $('repetir').hidden = !candidatos().length;

  $('lista').replaceChildren(...[['pendente', 'Pendentes'], ['pago', 'Pagos e recebidos']].flatMap(([status, titulo]) => {
    const grupo = lista.filter(l => l.status === status);
    if (!grupo.length) return [];
    const cabeca = el('li', 'secao');
    cabeca.append(el('span', '', titulo), el('span', 'contagem', String(grupo.length)));
    return [cabeca, ...grupo.map((l, i) => linhaDoLancamento(l, i === 0, i === grupo.length - 1))];
  }));

  const dias = diasSemBackup();
  const temDados = banco.lancamentos.length > 0;
  $('alerta-backup').hidden = !temDados || (dias !== null && dias <= 7);
  $('alerta-backup').textContent = dias === null
    ? 'Ainda não há backup. Toque para fazer agora.'
    : `Último backup há ${dias} dias. Toque para fazer agora.`;
  $('info-backup').textContent = banco.ultimoBackup
    ? `Último backup: ${new Date(banco.ultimoBackup).toLocaleString('pt-BR')}`
    : 'Nenhum backup feito ainda.';

  $('nome-1').value = banco.responsaveis[0];
  $('nome-2').value = banco.responsaveis[1];

  const excluidos = banco.lancamentos.filter(l => l.excluidoEm);
  $('lixeira-vazia').hidden = excluidos.length > 0;
  $('lixeira').replaceChildren(...excluidos.map(l => {
    const li = el('li');
    const texto = el('span', 'item', `${l.descricao} · ${MESES[l.mes - 1]}/${l.ano} · ${formatarValor(l.valor)}`);
    const voltar = el('button', '', 'Restaurar');
    voltar.type = 'button';
    voltar.addEventListener('click', () => alterar(b => marcarExclusao(b, l.id, false)).catch(e => avisar(e.message)));
    li.append(texto, voltar);
    return li;
  }));
}

function linhaDoLancamento(l, primeira, ultima) {
  const li = el('li', `linha${primeira ? ' primeira' : ''}${ultima ? ' ultima' : ''}`);
  const item = el('button', `item ${l.status}`);
  item.type = 'button';
  const figura = el('span', `categoria ${l.tipo}`);
  figura.append(icone(iconeDe(l.descricao, l.tipo)));
  const texto = el('span', 'nome');
  const quando = l.status !== 'pago' ? ''
    : l.dataPagamento ? ` · Pago em ${l.dataPagamento.split('-').reverse().join('/')}` : ' · Pago, sem data';
  texto.append(el('strong', '', l.descricao), el('small', '', `${l.responsavel}${quando}`));
  item.append(figura, texto, el('span', `valor ${l.tipo}`, `${l.tipo === 'receita' ? '+ ' : ''}${formatarValor(l.valor)}`));
  item.addEventListener('click', () => abrirLancamento(l));
  li.append(item);
  if (l.status === 'pendente') {
    const pagar = el('button', 'pagar', l.tipo === 'receita' ? 'Recebi' : 'Paguei');
    pagar.type = 'button';
    pagar.addEventListener('click', () => {
      pagar.disabled = true;
      alterar(b => salvarLancamento(b, { ...l, status: 'pago', dataPagamento: hojeISO() }))
        .catch(e => { pagar.disabled = false; avisar(`Não foi possível salvar: ${e.message}`); });
    });
    li.append(pagar);
  }
  return li;
}

function desenharVisoes() {
  $('faixa-demo').hidden = !temDemonstracao(banco);
  $('apagar-demo').hidden = !temDemonstracao(banco);
  $('assumir-demo').hidden = !temDemonstracao(banco);
  const este = new Date().getFullYear();
  const anos = [...new Set([...anosComDados(banco), este, este + 1, este + 2, este + 3])].sort((a, b) => a - b);
  if (!anos.includes(anoVisao)) anoVisao = este;
  $('v-ano').replaceChildren(...anos.map(a => new Option(a, a)));
  $('v-ano').value = anoVisao;
  if (!banco.responsaveis.includes(filtro)) filtro = '';
  $('v-responsavel').replaceChildren(new Option('Todos', ''), ...banco.responsaveis.map(n => new Option(n, n)));
  $('v-responsavel').value = filtro;
  segFiltro();
  // Só a tela visível é desenhada.
  $('v-periodo').value = recorte;
  if (abaAtual === 'painel') desenharPainel(banco, anoVisao, filtro || null, recorte);
  if (abaAtual === 'orcamento') desenharOrcamento(banco, anoVisao, filtro || null, { abrir: abrirOrcamento, copiar, apagar, ordem, ordenar: escolherOrdem });
  if (abaAtual === 'perguntar') desenharPerguntar(banco, anoVisao, filtro || null, recorte, consulta);
  if (abaAtual === 'investimentos') desenharInvestimentos(banco, anoVisao, { abrir: abrirAporte, metas: abrirMetas });
}

async function diagnostico() {
  let persistente = 'Não informado';
  if (navigator.storage?.persisted) persistente = (await navigator.storage.persisted()) ? 'Sim' : 'Não';
  const linhas = [
    ['Aberto pelo ícone', instalado() ? 'Sim' : 'Não'],
    ['Armazenamento persistente', persistente],
    ['Pronto para uso sem internet', navigator.serviceWorker?.controller ? 'Sim' : 'Ainda não'],
    ['Versão', VERSAO],
  ];
  $('diagnostico').replaceChildren(...linhas.flatMap(([a, b]) => [el('dt', '', a), el('dd', '', b)]));
}

const ABAS = {
  painel: 'Painel', lancamentos: 'Lançamentos', orcamento: 'Orçamento', investimentos: 'Investimentos', perguntar: 'Perguntar', config: 'Configurações',
};

function aba(nome) {
  abaAtual = nome;
  for (const n of Object.keys(ABAS)) {
    $(`painel-${n}`).hidden = n !== nome;
    $(`aba-${n}`).classList.toggle('ativa', n === nome);
  }
  $('titulo').textContent = ABAS[nome];
  $('filtros-visao').hidden = !['painel', 'orcamento', 'investimentos', 'perguntar'].includes(nome);
  $('filtros-visao').classList.toggle('sem-responsavel', nome === 'investimentos');
  $('campo-periodo').hidden = !['painel', 'perguntar'].includes(nome);
  if (nome === 'config') diagnostico();
  if (banco) desenharVisoes();
}

async function entrar(novoBanco, novaS) {
  banco = novoBanco;
  sessao = novaS;
  ultimoUso = Date.now();
  mostrar('tela-app');
  desenhar();
  aba('painel');
  try {
    await navigator.storage?.persist?.();
    if (limparLixeira(banco) !== banco) await alterar(b => limparLixeira(b));
  } catch (e) {
    avisar(e.message);
  }
}

function bloquear() {
  if (!banco) return;
  banco = null;
  sessao = null;
  editando = null;
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
  document.querySelectorAll('form').forEach(f => f.reset());
  $('lista').replaceChildren();
  $('lixeira').replaceChildren();
  rascunhos.clear();
  for (const id of ['fixas-lista', 'fixas-opcoes', 'm-meses', 'repetir-lista']) $(id).replaceChildren();
  aRepetir = [];
  for (const id of ['p-cartoes', 'p-graficos', 'o-conteudo', 'i-conteudo', 'q-conteudo']) $(id).replaceChildren();
  filtro = '';
  recorte = 'ano';
  Object.assign(consulta, { aberta: null, item: '', ordem: '' });
  Object.assign(naLista, { responsavel: '', tipo: '', status: '' });
  $('l-tipo').value = '';
  $('l-status').value = '';
  for (const id of ['l-tipo', 'l-status']) $(id).nextElementSibling.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(!b.dataset.valor)));
  for (const id of ['t-receitas', 't-despesas', 't-pendente', 't-realizado', 't-previsto']) $(id).textContent = '';
  mostrar('tela-bloqueio');
}

// ---------- Lançamento ----------

function ajustarData(preencher) {
  const pago = $('f-status').value === 'pago';
  $('campo-data').hidden = !pago;
  if (preencher && pago && !$('f-data').value) $('f-data').value = hojeISO();
}

function abrirLancamento(l) {
  editando = l || null;
  $('form-lancamento').reset();
  $('dialogo-titulo').textContent = l ? 'Editar lançamento' : 'Novo lançamento';
  $('f-responsavel').replaceChildren(...banco.responsaveis.map(n => new Option(n, n)));
  $('f-mes').replaceChildren(...MESES.map((n, i) => new Option(n, i + 1)));
  $('f-tipo').value = l?.tipo || naLista.tipo || 'despesa';
  $('f-descricao').value = l?.descricao || '';
  $('f-valor').value = l ? (l.valor / 100).toFixed(2).replace('.', ',') : '';
  $('f-responsavel').value = l?.responsavel || naLista.responsavel || banco.responsaveis[0];
  $('f-mes').value = l?.mes || periodo.mes;
  $('f-ano').value = l?.ano || periodo.ano;
  $('f-status').value = l?.status || 'pendente';
  $('f-data').value = l?.dataPagamento || '';
  $('excluir').hidden = !l;
  $('erro-lancamento').textContent = '';
  $('f-fixa').checked = !!l && ehFixa(banco, l);
  // Um pagamento importado sem data continua vazio até a pessoa informar.
  ajustarData(!l);
  segTipo();
  segStatus();
  $('dialogo').showModal();
}

let salvando = false;
$('form-lancamento').addEventListener('submit', async ev => {
  ev.preventDefault();
  if (salvando) return;   // evita lançamento duplicado por toque duplo
  salvando = true;
  const dados = {
    id: editando?.id,
    tipo: $('f-tipo').value,
    descricao: $('f-descricao').value,
    valor: lerValor($('f-valor').value),
    responsavel: $('f-responsavel').value,
    mes: Number($('f-mes').value),
    ano: Number($('f-ano').value),
    status: $('f-status').value,
    dataPagamento: $('f-data').value,
  };
  const repetir = $('f-fixa').checked;
  const antes = editando;
  const eraFixa = !!antes && ehFixa(banco, antes);
  try {
    await alterar(b => {
      let novo = salvarLancamento(b, dados);
      const limpo = { ...dados, descricao: dados.descricao.trim() };
      if (eraFixa && (!repetir || chaveFixa(antes) !== chaveFixa(limpo))) novo = ligarFixa(novo, antes, false);
      if (repetir) novo = ligarFixa(novo, limpo, true);
      return novo;
    });
    periodo = { ano: dados.ano, mes: dados.mes };
    desenhar();
    $('dialogo').close();
    avisar('Salvo.');
  } catch (e) {
    $('erro-lancamento').textContent = e.message;
  } finally {
    salvando = false;
  }
});

$('excluir').addEventListener('click', async () => {
  if (!editando || !confirm('Mover este lançamento para a lixeira?')) return;
  try {
    const id = editando.id;
    await alterar(b => marcarExclusao(b, id, true));
    $('dialogo').close();
    avisar('Movido para a lixeira.');
  } catch (e) {
    $('erro-lancamento').textContent = e.message;
  }
});

// ---------- Backup ----------

async function fazerBackup() {
  try {
    await fila;
    const agora = new Date().toISOString();
    const envelope = await cifrar(sessao, { ...banco, ultimoBackup: agora });
    const nome = `financas-backup-${hojeISO()}.json`;
    const arquivo = new File([JSON.stringify(envelope)], nome, { type: 'application/json' });
    if (navigator.canShare?.({ files: [arquivo] })) {
      await navigator.share({ files: [arquivo] });
    } else {
      const a = el('a');
      a.href = URL.createObjectURL(arquivo);
      a.download = nome;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    }
    await alterar(b => ({ ...b, ultimoBackup: agora }));
    avisar('Backup gerado. Confira se o arquivo está no app Arquivos.');
  } catch (e) {
    if (e.name !== 'AbortError') avisar(`Backup não concluído: ${e.message}`);
  }
}

function abrirRestauracao() {
  $('form-restaurar').reset();
  $('erro-restaurar').textContent = '';
  $('dialogo-restaurar').showModal();
}

$('form-restaurar').addEventListener('submit', async ev => {
  ev.preventDefault();
  $('erro-restaurar').textContent = 'Conferindo...';
  try {
    const arquivo = $('r-arquivo').files[0];
    if (!arquivo || arquivo.size > 20e6) throw new Error('Escolha um arquivo de backup.');
    let envelope;
    try { envelope = JSON.parse(await arquivo.text()); } catch { throw new Error('Este arquivo não é um backup deste app.'); }
    const lido = await abrir(envelope, $('r-senha').value);
    const ativos = lido.banco.lancamentos.filter(l => !l.excluidoEm).length;
    const atuais = banco ? banco.lancamentos.filter(l => !l.excluidoEm).length : 0;
    const quando = new Date(envelope.criadoEm).toLocaleString('pt-BR');
    const pergunta = `Backup de ${quando}, com ${ativos} lançamento(s).` +
      (banco ? ` Ele substitui os ${atuais} lançamento(s) atuais. Continuar?` : ' Restaurar?');
    if (!confirm(pergunta)) { $('erro-restaurar').textContent = ''; return; }
    // Com o app aberto, a senha atual continua. No primeiro uso, vale a senha do arquivo.
    const s = sessao || lido.sessao;
    await gravarCofre(await cifrar(s, lido.banco));
    $('dialogo-restaurar').close();
    $('form-restaurar').reset();
    await entrar(lido.banco, s);
    avisar('Backup restaurado.');
  } catch (e) {
    $('erro-restaurar').textContent = e.message;
  }
});

// ---------- Demonstração ----------

$('importar-demo').addEventListener('click', () => $('arquivo-demo').click());

$('arquivo-demo').addEventListener('change', async () => {
  const escolhido = $('arquivo-demo').files[0];
  $('arquivo-demo').value = '';
  if (!escolhido || !banco) return;
  try {
    let arquivo;
    try {
      if (escolhido.size > 5e6) throw new Error();
      arquivo = JSON.parse(await escolhido.text());
    } catch {
      throw new Error('Este arquivo não é um arquivo de demonstração válido.');
    }
    importarDemonstracao(banco, arquivo);   // valida tudo antes de perguntar
    const nomes = ligarResponsaveis(banco, arquivo.responsaveis);
    const proprios = banco.lancamentos.filter(l => !l.demo && !l.excluidoEm).length;
    const pergunta = `Importar ${arquivo.lancamentos.length} lançamentos de demonstração?\n` +
      arquivo.responsaveis.map((n, i) => `${n} → ${nomes[i]}`).join('\n') +
      (proprios ? `\nAtenção: seus ${proprios} lançamento(s) ficarão misturados nos totais até você apagar a demonstração.` : '');
    if (!confirm(pergunta)) return;
    await alterar(b => importarDemonstracao(b, arquivo));
    anoVisao = arquivo.lancamentos[0]?.ano || anoVisao;
    aba('painel');
    avisar('Demonstração importada.');
  } catch (e) {
    avisar(e.message);
  }
});

$('apagar-demo').addEventListener('click', async () => {
  if (!confirm('Apagar todos os dados de demonstração? O que você digitou no app continua.')) return;
  try {
    await alterar(b => apagarDemonstracao(b));
    avisar('Demonstração apagada.');
  } catch (e) {
    avisar(e.message);
  }
});

$('assumir-demo').addEventListener('click', async () => {
  if (!confirm('Usar os dados de demonstração como dados normais? O aviso sai e não será mais possível apagar só os fictícios.')) return;
  try {
    await alterar(b => assumirDemonstracao(b));
    avisar('Aviso removido. Os dados continuam no app.');
  } catch (e) {
    avisar(e.message);
  }
});

// ---------- Contas fixas ----------

const rascunhos = new Map();   // valores digitados e ainda não lançados

function desenharFixas() {
  const hoje = new Date();
  const passado = periodo.ano * 12 + periodo.mes < hoje.getFullYear() * 12 + hoje.getMonth() + 1;
  const temFixas = (banco.fixas || []).length > 0;
  const faltam = passado ? [] : faltandoNoMes(banco, periodo.ano, periodo.mes).filter(f => !naLista.responsavel || f.responsavel === naLista.responsavel);
  $('fixas').hidden = passado || (!temFixas && !banco.lancamentos.length) || naLista.status === 'pago';
  $('editar-fixas').textContent = temFixas ? 'Editar lista' : 'Montar lista';
  $('fixas-texto').textContent = !temFixas ? 'Monte a lista uma vez. Depois, todo mês você só digita o valor.'
    : faltam.length ? 'Digite o valor e toque em Lançar.' : 'Todas as contas fixas deste mês já foram lançadas.';

  const ordem = [...faltam].sort((a, b) => banco.responsaveis.indexOf(a.responsavel) - banco.responsaveis.indexOf(b.responsavel) ||
    (a.tipo === b.tipo ? a.nome.localeCompare(b.nome, 'pt-BR') : a.tipo === 'receita' ? -1 : 1));
  const linhas = [];
  let grupo = null;
  for (const f of ordem) {
    if (f.responsavel !== grupo) linhas.push(el('li', 'grupo', grupo = f.responsavel));
    const li = el('li', 'fixa');
    const nome = el('span', 'nome', f.nome);
    nome.append(el('small', '', f.ultimo === null ? 'Sem valor anterior' : `Último: ${formatarValor(f.ultimo)}`));
    const campo = el('input');
    const marca = `${f.id}|${periodo.ano}|${periodo.mes}`;
    campo.type = 'text';
    campo.inputMode = 'decimal';
    campo.placeholder = 'Valor';
    campo.autocomplete = 'off';
    campo.setAttribute('aria-label', `Valor de ${f.nome}, ${f.responsavel}`);
    campo.value = rascunhos.get(marca) || '';
    const botao = el('button', 'pagar', 'Lançar');
    botao.type = 'button';
    const { ano, mes } = periodo;
    const lancar = async () => {
      const valor = lerValor(campo.value);
      if (valor === null) { avisar('Informe um valor válido, como 150,00.'); campo.focus(); return; }
      botao.disabled = true;
      try {
        rascunhos.delete(marca);
        await alterar(b => lancarFixa(b, f.id, ano, mes, valor));
        avisar(`${f.nome} lançado.`);
      } catch (e) {
        rascunhos.set(marca, campo.value);
        botao.disabled = false;
        avisar(`Não foi possível salvar: ${e.message}`);
      }
    };
    campo.addEventListener('input', () => rascunhos.set(marca, campo.value));
    campo.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); lancar(); } });
    botao.addEventListener('click', lancar);
    li.append(nome, campo, botao);
    linhas.push(li);
  }
  $('fixas-lista').replaceChildren(...linhas);
}

let opcoes = [];

$('editar-fixas').addEventListener('click', () => {
  const atuais = banco.fixas || [];
  const sugestoes = sugerirFixas(banco);
  // Com lista já salva, vale o que está salvo; sem lista, vale a sugestão.
  opcoes = [...atuais.map(f => ({ ...f, marcada: true })),
    ...sugestoes.filter(s => !atuais.some(f => f.chave === s.chave)).map(s => ({ ...s, marcada: !atuais.length && s.marcada }))];
  const blocos = [];
  for (const nome of banco.responsaveis) {
    blocos.push(el('h3', '', nome));
    const doNome = opcoes.filter(o => o.responsavel === nome)
      .sort((a, b) => Number(b.marcada) - Number(a.marcada) || a.descricao.localeCompare(b.descricao, 'pt-BR'));
    for (const o of doNome) {
      const rotulo = el('label', 'marcar');
      const caixa = el('input');
      caixa.type = 'checkbox';
      caixa.checked = o.marcada;
      caixa.addEventListener('change', () => { o.marcada = caixa.checked; });
      const texto = el('span', '', o.descricao);
      const detalhe = [o.tipo === 'receita' ? 'Receita' : 'Despesa'];
      if (o.parcela) detalhe.push(`parcela ${o.parcela.numero} de ${o.parcela.total} em ${MESES[o.parcela.mes - 1].toLocaleLowerCase('pt-BR')}`);
      else if (o.meses) detalhe.push(o.meses === 1 ? '1 mês' : `${o.meses} meses`);
      texto.append(el('small', '', detalhe.join(' · ')));
      rotulo.append(caixa, texto);
      blocos.push(rotulo);
    }
  }
  $('fixas-opcoes').replaceChildren(...blocos);
  $('dialogo-fixas').showModal();
});

$('fixas-cancelar').addEventListener('click', () => $('dialogo-fixas').close());

$('form-fixas').addEventListener('submit', async ev => {
  ev.preventDefault();
  try {
    await alterar(b => definirFixas(b, opcoes.filter(o => o.marcada)));
    $('dialogo-fixas').close();
    avisar('Lista salva.');
  } catch (e) {
    avisar(e.message);
  }
});

// ---------- Repetir o mês anterior ----------

let aRepetir = [];   // linhas da janela: { item, caixa, campo }
let mesRepetido = null;

// O que dá para trazer do mês anterior, respeitando o responsável escolhido na lista.
function candidatos() {
  return paraRepetir(banco, periodo.ano, periodo.mes).filter(c => !naLista.responsavel || c.responsavel === naLista.responsavel);
}

function contarRepetir() {
  const n = aRepetir.filter(r => r.caixa.checked).length;
  $('repetir-salvar').textContent = `Lançar ${n}`;
  $('repetir-salvar').disabled = !n;
  $('repetir-todas').textContent = n === aRepetir.length ? 'Desmarcar todos' : 'Marcar todos';
  aRepetir.forEach(r => { r.campo.disabled = !r.caixa.checked; });
}

$('repetir').addEventListener('click', () => {
  const itens = candidatos().sort((a, b) => banco.responsaveis.indexOf(a.responsavel) - banco.responsaveis.indexOf(b.responsavel) ||
    (a.tipo === b.tipo ? a.descricao.localeCompare(b.descricao, 'pt-BR') : a.tipo === 'receita' ? -1 : 1));
  mesRepetido = { ano: periodo.ano, mes: periodo.mes };
  const anterior = MESES[(periodo.mes + 10) % 12].toLocaleLowerCase('pt-BR');
  $('repetir-titulo').textContent = `Repetir ${anterior} em ${MESES[periodo.mes - 1].toLocaleLowerCase('pt-BR')}`;
  $('erro-repetir').textContent = '';
  const blocos = [];
  let grupo = null;
  aRepetir = itens.map(item => {
    if (item.responsavel !== grupo) blocos.push(el('h3', '', grupo = item.responsavel));
    const linha = el('div', 'repetido');
    const rotulo = el('label', 'marcar');
    const caixa = el('input');
    caixa.type = 'checkbox';
    caixa.checked = true;
    caixa.addEventListener('change', contarRepetir);
    const texto = el('span', '', item.descricao);
    texto.append(el('small', '', `${item.tipo === 'receita' ? 'Receita' : 'Despesa'}${item.parcela ? ' · próxima parcela' : ''}`));
    rotulo.append(caixa, texto);
    const campo = el('input');
    campo.type = 'text';
    campo.inputMode = 'decimal';
    campo.value = emTexto(item.valor);
    campo.setAttribute('aria-label', `Valor de ${item.descricao}, ${item.responsavel}`);
    linha.append(rotulo, campo);
    blocos.push(linha);
    return { item, caixa, campo };
  });
  $('repetir-lista').replaceChildren(...blocos);
  contarRepetir();
  $('dialogo-repetir').showModal();
});

$('repetir-todas').addEventListener('click', () => {
  const marcar = aRepetir.some(r => !r.caixa.checked);
  aRepetir.forEach(r => { r.caixa.checked = marcar; });
  contarRepetir();
});

$('repetir-cancelar').addEventListener('click', () => $('dialogo-repetir').close());

// "Ir" ou Enter no teclado não confirma a lista inteira por engano.
$('form-repetir').addEventListener('keydown', ev => { if (ev.key === 'Enter' && ev.target.tagName === 'INPUT') ev.preventDefault(); });

$('form-repetir').addEventListener('submit', async ev => {
  ev.preventDefault();
  const escolhidos = aRepetir.filter(r => r.caixa.checked).map(r => ({ origem: r.item.origem, valor: lerValor(r.campo.value), nome: r.item.descricao }));
  const errado = escolhidos.find(e => !e.valor);
  if (errado) { $('erro-repetir').textContent = `Confira o valor de ${errado.nome}, como 150,00.`; return; }
  $('repetir-salvar').disabled = true;
  try {
    await alterar(b => repetirLancamentos(b, mesRepetido.ano, mesRepetido.mes, escolhidos));
    $('dialogo-repetir').close();
    avisar(`${escolhidos.length} ${escolhidos.length === 1 ? 'lançamento criado' : 'lançamentos criados'} como pendentes.`);
  } catch (e) {
    $('erro-repetir').textContent = e.message;
    $('repetir-salvar').disabled = false;
  }
});

// ---------- Orçamento e metas (12 meses) ----------

let emEdicao = null;   // { modo: 'orcamento' | 'metas', id, ano }
const emTexto = v => (v ? (v / 100).toFixed(2).replace('.', ',') : '');

function montarMeses(valores) {
  $('m-meses').replaceChildren(...MESES.map((nome, i) => {
    const rotulo = el('label', '', nome.slice(0, 3));
    const campo = el('input');
    campo.type = 'text';
    campo.inputMode = 'decimal';
    campo.placeholder = '0,00';
    campo.setAttribute('aria-label', nome);
    campo.value = emTexto(valores[i]);
    rotulo.append(campo);
    return rotulo;
  }));
}

function abrirMeses(titulo, edicao, valores) {
  emEdicao = edicao;
  $('form-meses').reset();
  $('meses-titulo').textContent = titulo;
  $('meses-item').hidden = edicao.modo !== 'orcamento';
  $('m-excluir').hidden = !edicao.id;
  $('erro-meses').textContent = '';
  montarMeses(valores);
  $('dialogo-meses').showModal();
}

function abrirOrcamento(item) {
  abrirMeses(item ? `Orçamento ${item.ano}` : `Novo item de ${anoVisao}`,
    { modo: 'orcamento', id: item?.id, ano: item?.ano || anoVisao }, item?.valores || []);
  $('m-responsavel').replaceChildren(...banco.responsaveis.map(n => new Option(n, n)));
  $('m-tipo').value = item?.tipo || 'despesa';
  $('m-descricao').value = item?.descricao || '';
  $('m-responsavel').value = item?.responsavel || filtro || banco.responsaveis[0];
  segTipoOrcamento();
}

function abrirMetas() {
  const valores = MESES.map((_, i) => (banco.metas || []).filter(m => m.ano === anoVisao && m.mes === i + 1).reduce((s, m) => s + m.valor, 0));
  abrirMeses(`Meta de investimento ${anoVisao}`, { modo: 'metas', ano: anoVisao }, valores);
}

async function apagar(ano, responsavel, n) {
  const de = responsavel ? ` de ${responsavel}` : '';
  const itens = n === 1 ? 'o item' : `os ${n} itens`;
  if (!confirm(`Apagar ${itens}${de} do orçamento de ${ano}? Não há lixeira: não dá para desfazer. Os lançamentos não mudam.`)) return;
  try {
    await alterar(b => apagarOrcamento(b, ano, responsavel));
    avisar('Orçamento apagado.');
  } catch (e) {
    avisar(e.message);
  }
}

async function copiar(de, para) {
  if (!confirm(`Copiar o orçamento de ${de} para ${para}? Depois você pode alterar ou excluir cada item.`)) return;
  try {
    await alterar(b => copiarOrcamento(b, de, para));
    avisar('Orçamento copiado.');
  } catch (e) {
    avisar(e.message);
  }
}

$('m-preencher').addEventListener('click', () => {
  if (lerValor($('m-todos').value) === null) { $('erro-meses').textContent = 'Informe o valor, como 150,00.'; return; }
  $('erro-meses').textContent = '';
  $('m-meses').querySelectorAll('input').forEach(c => { c.value = $('m-todos').value; });
});

$('m-cancelar').addEventListener('click', () => $('dialogo-meses').close());

$('m-excluir').addEventListener('click', async () => {
  if (!emEdicao?.id || !confirm('Excluir este item do orçamento? Não há lixeira para ele.')) return;
  try {
    await alterar(b => excluirOrcamento(b, emEdicao.id));
    $('dialogo-meses').close();
    avisar('Item excluído.');
  } catch (e) {
    $('erro-meses').textContent = e.message;
  }
});

$('form-meses').addEventListener('submit', async ev => {
  ev.preventDefault();
  const valores = [...$('m-meses').querySelectorAll('input')].map(c => (c.value.trim() ? lerValor(c.value) : 0));
  const { modo, id, ano } = emEdicao;
  try {
    await alterar(b => (modo === 'metas' ? definirMetas(b, ano, valores) : salvarOrcamento(b, {
      id, ano, valores, tipo: $('m-tipo').value, descricao: $('m-descricao').value, responsavel: $('m-responsavel').value,
    })));
    $('dialogo-meses').close();
    avisar('Salvo.');
  } catch (e) {
    $('erro-meses').textContent = e.message;
  }
});

// ---------- Aporte ----------

let aporteId = null;
let salvandoAporte = false;
const OUTRO = '__outro';

function ajustarOutro() { $('campo-outro').hidden = $('a-tipo').value !== OUTRO; }
$('a-tipo').addEventListener('change', ajustarOutro);

function abrirAporte(a) {
  aporteId = a?.id || null;
  $('form-aporte').reset();
  $('aporte-titulo').textContent = a ? 'Editar aporte' : 'Novo aporte';
  const tipos = [...new Set([...MODALIDADES, ...(banco.aportes || []).map(x => x.modalidade)])];
  $('a-tipo').replaceChildren(...tipos.map(t => new Option(t, t)), new Option('Outro (digitar)', OUTRO));
  $('a-mes').replaceChildren(...MESES.map((n, i) => new Option(n, i + 1)));
  const hoje = new Date();
  $('a-tipo').value = a?.modalidade || MODALIDADES[0];
  $('a-instituicao').value = a?.instituicao || '';
  $('a-mes').value = a?.mes || (anoVisao === hoje.getFullYear() ? hoje.getMonth() + 1 : 1);
  $('a-ano').value = a?.ano || anoVisao;
  $('a-valor').value = emTexto(a?.valor);
  $('a-excluir').hidden = !a;
  $('erro-aporte').textContent = '';
  ajustarOutro();
  $('dialogo-aporte').showModal();
}

$('a-cancelar').addEventListener('click', () => $('dialogo-aporte').close());

$('a-excluir').addEventListener('click', async () => {
  if (!aporteId || !confirm('Excluir este aporte? Não há lixeira para ele.')) return;
  try {
    await alterar(b => excluirAporte(b, aporteId));
    $('dialogo-aporte').close();
    avisar('Aporte excluído.');
  } catch (e) {
    $('erro-aporte').textContent = e.message;
  }
});

$('form-aporte').addEventListener('submit', async ev => {
  ev.preventDefault();
  if (salvandoAporte) return;
  salvandoAporte = true;
  const dados = {
    id: aporteId,
    modalidade: $('a-tipo').value === OUTRO ? $('a-outro').value : $('a-tipo').value,
    instituicao: $('a-instituicao').value,
    mes: Number($('a-mes').value),
    ano: Number($('a-ano').value),
    valor: lerValor($('a-valor').value),
  };
  try {
    await alterar(b => salvarAporte(b, dados));
    anoVisao = dados.ano;
    desenhar();
    $('dialogo-aporte').close();
    avisar('Aporte salvo.');
  } catch (e) {
    $('erro-aporte').textContent = e.message;
  } finally {
    salvandoAporte = false;
  }
});

// ---------- Aparência ----------

// A paleta é só preferência de tela: fica fora do cofre para valer já na tela de senha.
function aplicarTema(tema) {
  const escolhido = ['a', 'b', 'c', 'd'].includes(tema) ? tema : 'a';
  document.documentElement.dataset.tema = escolhido;
  document.querySelectorAll('.tema').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tema === escolhido)));
}
let temaSalvo = null;
try { temaSalvo = localStorage.getItem('financas-tema'); } catch { /* sem armazenamento: usa a padrão */ }
aplicarTema(temaSalvo);
document.querySelectorAll('.tema').forEach(b => b.addEventListener('click', () => {
  aplicarTema(b.dataset.tema);
  try { localStorage.setItem('financas-tema', b.dataset.tema); } catch { avisar('Não foi possível guardar a escolha.'); }
}));

// ---------- Eventos ----------

$('form-inicio').addEventListener('submit', async ev => {
  ev.preventDefault();
  const senha = $('nova-senha').value;
  const nomes = [$('resp-1').value.trim(), $('resp-2').value.trim()];
  if (senha.length < 8) return avisar('A senha precisa de pelo menos 8 caracteres.');
  if (senha !== $('nova-senha-2').value) return avisar('As senhas não são iguais.');
  if (!nomes[0] || !nomes[1] || nomes[0] === nomes[1]) return avisar('Informe dois nomes diferentes.');
  try {
    if (await lerCofre()) return location.reload();   // nunca sobrescreve um cofre existente
    const s = await novaSessao(senha);
    const novo = bancoVazio(nomes);
    await gravarCofre(await cifrar(s, novo));
    $('form-inicio').reset();
    await entrar(novo, s);
  } catch (e) {
    avisar(`Não foi possível criar: ${e.message}`);
  }
});

$('form-bloqueio').addEventListener('submit', async ev => {
  ev.preventDefault();
  const botao = ev.target.querySelector('button');
  botao.disabled = true;
  try {
    const lido = await abrir(await lerCofre(), $('senha').value);
    $('senha').value = '';
    await entrar(lido.banco, lido.sessao);
  } catch (e) {
    avisar(e.message);
  } finally {
    botao.disabled = false;
  }
});

$('form-nomes').addEventListener('submit', async ev => {
  ev.preventDefault();
  const nomes = [$('nome-1').value, $('nome-2').value];
  try {
    await alterar(b => renomearResponsaveis(b, nomes));
    avisar('Nomes salvos.');
  } catch (e) {
    avisar(e.message);
  }
});

$('apagar-tudo').addEventListener('click', async () => {
  if (!confirm('Apagar todos os dados deste app? Não há como desfazer sem um backup.')) return;
  if (prompt('Para confirmar, digite APAGAR') !== 'APAGAR') return;
  await fila;
  await apagarCofre();
  location.reload();
});

function mudarMes(passo) {
  const d = new Date(periodo.ano, periodo.mes - 1 + passo, 1);
  periodo = { ano: d.getFullYear(), mes: d.getMonth() + 1 };
  desenhar();
}

$('mes-anterior').addEventListener('click', () => mudarMes(-1));
$('mes-seguinte').addEventListener('click', () => mudarMes(1));
$('novo').addEventListener('click', () => abrirLancamento());
$('cancelar').addEventListener('click', () => $('dialogo').close());
$('r-cancelar').addEventListener('click', () => $('dialogo-restaurar').close());
$('f-status').addEventListener('change', () => ajustarData(true));
for (const n of Object.keys(ABAS)) $(`aba-${n}`).addEventListener('click', () => aba(n));
$('v-ano').addEventListener('change', () => { anoVisao = Number($('v-ano').value); desenharVisoes(); });
$('v-responsavel').addEventListener('change', () => { filtro = $('v-responsavel').value; desenharVisoes(); });
$('bloquear').addEventListener('click', bloquear);
$('fazer-backup').addEventListener('click', fazerBackup);
$('alerta-backup').addEventListener('click', fazerBackup);
document.querySelectorAll('[data-acao="restaurar"]').forEach(b => b.addEventListener('click', abrirRestauracao));
$('ignorar-instalar').addEventListener('click', () => { $('aviso-instalar').hidden = true; $('form-inicio').hidden = false; });

// Bloqueio automático por inatividade ou por ficar em segundo plano.
for (const tipo of ['pointerdown', 'keydown']) document.addEventListener(tipo, () => { ultimoUso = Date.now(); }, true);
function conferirBloqueio() {
  const limite = MINUTOS_PARA_BLOQUEAR * 60000;
  if (banco && (Date.now() - ultimoUso > limite || (saiuEm && Date.now() - saiuEm > 120000))) bloquear();
}
setInterval(conferirBloqueio, 15000);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { saiuEm = Date.now(); return; }
  conferirBloqueio();
  saiuEm = null;
});

async function iniciar() {
  if (!window.isSecureContext || !crypto.subtle) {
    document.body.replaceChildren(el('p', 'aviso', 'Abra o app pelo endereço que começa com https.'));
    return;
  }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  try {
    if (await lerCofre()) {
      mostrar('tela-bloqueio');
    } else {
      mostrar('tela-inicio');
      if (!instalado()) { $('aviso-instalar').hidden = false; $('form-inicio').hidden = true; }
    }
  } catch (e) {
    document.body.replaceChildren(el('p', 'aviso', `Não foi possível acessar o armazenamento: ${e.message}`));
  }
}

iniciar();
