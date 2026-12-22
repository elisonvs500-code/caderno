import {
  VERSAO, MESES, bancoVazio, lerValor, formatarValor, hojeISO, salvarLancamento, marcarExclusao,
  limparLixeira, renomearResponsaveis, doMes, totais, novaSessao, cifrar, abrir,
  temDemonstracao, apagarDemonstracao, assumirDemonstracao, ligarResponsaveis, importarDemonstracao, anosComDados,
} from './core.js';
import { desenharPainel, desenharOrcamento, desenharInvestimentos } from './painel.js';

const $ = id => document.getElementById(id);
const MINUTOS_PARA_BLOQUEAR = 5;

let banco = null;     // só existe em memória enquanto o app está desbloqueado
let sessao = null;    // chave de cifragem em memória
let editando = null;
let abaAtual = 'painel';
let anoVisao = new Date().getFullYear();
let filtro = '';      // responsável escolhido no painel e no orçamento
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
  const lista = doMes(banco, periodo.ano, periodo.mes)
    .sort((a, b) => (a.status === b.status ? a.descricao.localeCompare(b.descricao, 'pt-BR') : a.status === 'pendente' ? -1 : 1));
  const t = totais(lista);
  $('mes-atual').textContent = `${MESES[periodo.mes - 1]} de ${periodo.ano}`;
  $('t-receitas').textContent = formatarValor(t.receitas);
  $('t-despesas').textContent = formatarValor(t.despesas);
  $('t-pendente').textContent = formatarValor(t.pendente);
  $('t-realizado').textContent = formatarValor(t.saldoRealizado);
  $('t-previsto').textContent = formatarValor(t.saldoPrevisto);
  $('vazio').hidden = lista.length > 0;

  $('lista').replaceChildren(...lista.map(l => {
    const li = el('li');
    const item = el('button', `item ${l.status}`);
    item.type = 'button';
    const esq = el('span');
    const quando = l.status !== 'pago' ? 'Pendente'
      : l.dataPagamento ? `Pago em ${l.dataPagamento.split('-').reverse().join('/')}` : 'Pago, sem data';
    esq.append(el('strong', '', l.descricao), el('small', '', `${l.tipo === 'receita' ? 'Receita' : 'Despesa'} · ${l.responsavel} · ${quando}`));
    item.append(esq, el('span', `valor ${l.tipo}`, formatarValor(l.valor)));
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

function desenharVisoes() {
  $('faixa-demo').hidden = !temDemonstracao(banco);
  $('apagar-demo').hidden = !temDemonstracao(banco);
  $('assumir-demo').hidden = !temDemonstracao(banco);
  const anos = [...new Set([...anosComDados(banco), new Date().getFullYear()])].sort((a, b) => a - b);
  if (!anos.includes(anoVisao)) anoVisao = anos[anos.length - 1];
  $('v-ano').replaceChildren(...anos.map(a => new Option(a, a)));
  $('v-ano').value = anoVisao;
  if (!banco.responsaveis.includes(filtro)) filtro = '';
  $('v-responsavel').replaceChildren(new Option('Todos', ''), ...banco.responsaveis.map(n => new Option(n, n)));
  $('v-responsavel').value = filtro;
  // Só a tela visível é desenhada.
  if (abaAtual === 'painel') desenharPainel(banco, anoVisao, filtro || null);
  if (abaAtual === 'orcamento') desenharOrcamento(banco, anoVisao, filtro || null);
  if (abaAtual === 'investimentos') desenharInvestimentos(banco, anoVisao);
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
  painel: 'Painel', lancamentos: 'Lançamentos', orcamento: 'Orçamento', investimentos: 'Investimentos', config: 'Configurações',
};

function aba(nome) {
  abaAtual = nome;
  for (const n of Object.keys(ABAS)) {
    $(`painel-${n}`).hidden = n !== nome;
    $(`aba-${n}`).classList.toggle('ativa', n === nome);
  }
  $('titulo').textContent = ABAS[nome];
  $('filtros-visao').hidden = !['painel', 'orcamento', 'investimentos'].includes(nome);
  $('campo-filtro').hidden = nome === 'investimentos';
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
  for (const id of ['p-cartoes', 'p-graficos', 'o-conteudo', 'i-conteudo']) $(id).replaceChildren();
  filtro = '';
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
  $('f-tipo').value = l?.tipo || 'despesa';
  $('f-descricao').value = l?.descricao || '';
  $('f-valor').value = l ? (l.valor / 100).toFixed(2).replace('.', ',') : '';
  $('f-responsavel').value = l?.responsavel || banco.responsaveis[0];
  $('f-mes').value = l?.mes || periodo.mes;
  $('f-ano').value = l?.ano || periodo.ano;
  $('f-status').value = l?.status || 'pendente';
  $('f-data').value = l?.dataPagamento || '';
  $('excluir').hidden = !l;
  $('erro-lancamento').textContent = '';
  // Um pagamento importado sem data continua vazio até a pessoa informar.
  ajustarData(!l);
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
  try {
    await alterar(b => salvarLancamento(b, dados));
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
