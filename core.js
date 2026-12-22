// Regras de dados, sem acesso à tela. Nenhum nome ou valor pessoal fica no código.

export const VERSAO = '0.4.0';
export const ITERACOES = 600000;
export const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

export function bancoVazio(responsaveis) {
  return { versao: 1, responsaveis: [...responsaveis], lancamentos: [], ultimoBackup: null };
}

// "1.234,56", "1234,5", "1234.56" ou "R$ 10" viram centavos. Retorna null se inválido.
export function lerValor(texto) {
  let t = String(texto).replace(/R\$/i, '').replace(/\s/g, '');
  if (t.includes(',')) {
    if (!/^(\d+|\d{1,3}(\.\d{3})+),\d{1,2}$/.test(t)) return null;
    t = t.replace(/\./g, '').replace(',', '.');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(t)) {
    t = t.replace(/\./g, '');
  }
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const [inteiro, fracao = ''] = t.split('.');
  const centavos = Number(inteiro) * 100 + Number(fracao.padEnd(2, '0'));
  return Number.isSafeInteger(centavos) ? centavos : null;
}

export function formatarValor(centavos) {
  return (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function hojeISO(data = new Date()) {
  const p = n => String(n).padStart(2, '0');
  return `${data.getFullYear()}-${p(data.getMonth() + 1)}-${p(data.getDate())}`;
}

export function validarLancamento(l, responsaveis) {
  if (l.tipo !== 'receita' && l.tipo !== 'despesa') return 'Escolha Receita ou Despesa.';
  if (!String(l.descricao || '').trim()) return 'Informe a descrição.';
  if (!Number.isSafeInteger(l.valor) || l.valor < 0) return 'Informe um valor válido, como 150,00.';
  if (!responsaveis.includes(l.responsavel)) return 'Escolha o responsável.';
  if (!Number.isInteger(l.mes) || l.mes < 1 || l.mes > 12) return 'Escolha o mês.';
  if (!Number.isInteger(l.ano) || l.ano < 2000 || l.ano > 2100) return 'Informe o ano.';
  if (l.status !== 'pago' && l.status !== 'pendente') return 'Escolha o status.';
  if (l.status === 'pago' && !/^\d{4}-\d{2}-\d{2}$/.test(l.dataPagamento || '')) return 'Informe a data do pagamento.';
  return null;
}

// Cria ou altera um lançamento sem modificar o banco recebido.
export function salvarLancamento(banco, dados, agora = new Date()) {
  const limpo = {
    tipo: dados.tipo,
    descricao: String(dados.descricao || '').trim(),
    valor: dados.valor,
    responsavel: dados.responsavel,
    mes: dados.mes,
    ano: dados.ano,
    status: dados.status || 'pendente',
    dataPagamento: dados.status === 'pago' ? dados.dataPagamento : null,
  };
  const erro = validarLancamento(limpo, banco.responsaveis);
  if (erro) throw new Error(erro);
  const carimbo = agora.toISOString();
  const lancamentos = dados.id
    ? banco.lancamentos.map(l => (l.id === dados.id ? { ...l, ...limpo, alteradoEm: carimbo } : l))
    : [...banco.lancamentos, { id: crypto.randomUUID(), ...limpo, criadoEm: carimbo, alteradoEm: carimbo, excluidoEm: null }];
  return { ...banco, lancamentos };
}

export function marcarExclusao(banco, id, excluido, agora = new Date()) {
  const carimbo = agora.toISOString();
  return {
    ...banco,
    lancamentos: banco.lancamentos.map(l =>
      (l.id === id ? { ...l, excluidoEm: excluido ? carimbo : null, alteradoEm: carimbo } : l)),
  };
}

// A lixeira guarda por 30 dias.
export function limparLixeira(banco, agora = new Date()) {
  const limite = agora.getTime() - 30 * 86400000;
  const lancamentos = banco.lancamentos.filter(l => !l.excluidoEm || Date.parse(l.excluidoEm) > limite);
  return lancamentos.length === banco.lancamentos.length ? banco : { ...banco, lancamentos };
}

export function renomearResponsaveis(banco, novos) {
  const nomes = novos.map(n => String(n).trim());
  if (nomes.length !== banco.responsaveis.length || nomes.some(n => !n)) throw new Error('Informe os dois nomes.');
  if (new Set(nomes).size !== nomes.length) throw new Error('Os nomes precisam ser diferentes.');
  return {
    ...banco,
    responsaveis: nomes,
    lancamentos: banco.lancamentos.map(l => ({ ...l, responsavel: nomes[banco.responsaveis.indexOf(l.responsavel)] })),
    orcamento: (banco.orcamento || []).map(o => ({ ...o, responsavel: nomes[banco.responsaveis.indexOf(o.responsavel)] })),
  };
}

export function doMes(banco, ano, mes) {
  return banco.lancamentos.filter(l => !l.excluidoEm && l.ano === ano && l.mes === mes);
}

export function totais(lista) {
  const soma = f => lista.filter(f).reduce((s, l) => s + l.valor, 0);
  const receitas = soma(l => l.tipo === 'receita');
  const despesas = soma(l => l.tipo === 'despesa');
  return {
    receitas,
    despesas,
    pendente: soma(l => l.tipo === 'despesa' && l.status === 'pendente'),
    saldoPrevisto: receitas - despesas,
    saldoRealizado: soma(l => l.tipo === 'receita' && l.status === 'pago') - soma(l => l.tipo === 'despesa' && l.status === 'pago'),
  };
}

// ---------- Demonstração ----------

export function temDemonstracao(banco) {
  return [banco.lancamentos, banco.orcamento, banco.aportes, banco.metas].some(l => (l || []).some(x => x.demo));
}

export function apagarDemonstracao(banco) {
  const reais = l => (l || []).filter(x => !x.demo);
  return { ...banco, lancamentos: reais(banco.lancamentos), orcamento: reais(banco.orcamento), aportes: reais(banco.aportes), metas: reais(banco.metas) };
}

// Passa a tratar a demonstração como dados normais: nada é apagado, só sai a marca.
export function assumirDemonstracao(banco) {
  const semMarca = l => (l || []).map(({ demo, ...resto }) => resto);
  return { ...banco, lancamentos: semMarca(banco.lancamentos), orcamento: semMarca(banco.orcamento), aportes: semMarca(banco.aportes), metas: semMarca(banco.metas) };
}

// Liga cada responsável do arquivo a um do app: pela inicial e, se não der, pela ordem.
export function ligarResponsaveis(banco, nomesArquivo) {
  const inicial = n => String(n).trim().normalize('NFD').charAt(0).toLocaleUpperCase('pt-BR');
  const porInicial = nomesArquivo.map(n => banco.responsaveis.find(r => inicial(r) === inicial(n)));
  return porInicial.every(Boolean) && new Set(porInicial).size === porInicial.length ? porInicial : [...banco.responsaveis];
}

// Substitui a demonstração anterior. Nada do que foi digitado no app é alterado.
export function importarDemonstracao(banco, arquivo, agora = new Date()) {
  const recusar = () => { throw new Error('Este arquivo não é um arquivo de demonstração válido.'); };
  if (!arquivo || arquivo.app !== 'financas' || arquivo.tipo !== 'demonstracao' || arquivo.formato !== 1) recusar();
  for (const k of ['responsaveis', 'lancamentos', 'orcamento', 'aportes', 'metas']) if (!Array.isArray(arquivo[k])) recusar();
  if (arquivo.responsaveis.length !== 2) recusar();
  const nomes = ligarResponsaveis(banco, arquivo.responsaveis);
  const carimbo = agora.toISOString();
  const texto = v => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 80) : recusar());
  const centavos = v => (Number.isSafeInteger(v) && v >= 0 ? v : recusar());
  const inteiro = (v, min, max) => (Number.isInteger(v) && v >= min && v <= max ? v : recusar());
  const opcao = (v, lista) => (lista.includes(v) ? v : recusar());
  const marca = () => ({ id: crypto.randomUUID(), demo: true });

  const lancamentos = arquivo.lancamentos.map(l => ({
    ...marca(),
    tipo: opcao(l.tipo, ['receita', 'despesa']),
    descricao: texto(l.descricao),
    valor: centavos(l.valor),
    responsavel: nomes[inteiro(l.responsavel, 0, 1)],
    mes: inteiro(l.mes, 1, 12),
    ano: inteiro(l.ano, 2000, 2100),
    status: opcao(l.status, ['pago', 'pendente']),
    // Na planilha há pagamentos sem data. Ela fica vazia em vez de ser inventada.
    dataPagamento: l.status === 'pago' && /^\d{4}-\d{2}-\d{2}$/.test(l.dataPagamento || '') ? l.dataPagamento : null,
    criadoEm: carimbo, alteradoEm: carimbo, excluidoEm: null,
  }));
  const orcamento = arquivo.orcamento.map(o => ({
    ...marca(),
    tipo: opcao(o.tipo, ['receita', 'despesa']),
    descricao: texto(o.descricao),
    responsavel: nomes[inteiro(o.responsavel, 0, 1)],
    ano: inteiro(o.ano, 2000, 2100),
    valores: Array.isArray(o.valores) && o.valores.length === 12 ? o.valores.map(centavos) : recusar(),
  }));
  const aportes = arquivo.aportes.map(a => ({
    ...marca(), ano: inteiro(a.ano, 2000, 2100), mes: inteiro(a.mes, 1, 12), modalidade: texto(a.modalidade), valor: centavos(a.valor),
  }));
  const metas = arquivo.metas.map(m => ({ ...marca(), ano: inteiro(m.ano, 2000, 2100), mes: inteiro(m.mes, 1, 12), valor: centavos(m.valor) }));

  const limpo = apagarDemonstracao(banco);
  return {
    ...limpo,
    lancamentos: [...limpo.lancamentos, ...lancamentos],
    orcamento: [...limpo.orcamento, ...orcamento],
    aportes: [...limpo.aportes, ...aportes],
    metas: [...limpo.metas, ...metas],
  };
}

// ---------- Visão anual ----------

export function anosComDados(banco) {
  const anos = [...banco.lancamentos.filter(l => !l.excluidoEm), ...(banco.orcamento || []), ...(banco.aportes || []), ...(banco.metas || [])].map(x => x.ano);
  return [...new Set(anos)].sort((a, b) => a - b);
}

// Totais de cada mês do ano. Investimentos não têm responsável, então não são filtrados.
export function resumoAnual(banco, ano, responsavel = null) {
  const soma = (lista, f, v = x => x.valor) => (lista || []).filter(f).reduce((s, x) => s + v(x), 0);
  const meu = x => !responsavel || x.responsavel === responsavel;
  return Array.from({ length: 12 }, (_, i) => {
    const l = banco.lancamentos.filter(x => !x.excluidoEm && x.ano === ano && x.mes === i + 1 && meu(x));
    const t = totais(l);
    const orcado = tipo => soma(banco.orcamento, o => o.ano === ano && o.tipo === tipo && meu(o), o => o.valores[i]);
    const noMes = x => x.ano === ano && x.mes === i + 1;
    return {
      ...t,
      orcadoReceitas: orcado('receita'),
      orcadoDespesas: orcado('despesa'),
      investido: soma(banco.aportes, noMes),
      meta: soma(banco.metas, noMes),
    };
  });
}

// ---------- Cifragem ----------

const enc = new TextEncoder();
const dec = new TextDecoder();

function paraBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

function deBase64(texto) {
  return Uint8Array.from(atob(texto), c => c.charCodeAt(0));
}

export async function derivarChave(senha, sal, iteracoes = ITERACOES) {
  const base = await crypto.subtle.importKey('raw', enc.encode(senha.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: iteracoes },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export async function novaSessao(senha, iteracoes = ITERACOES) {
  const sal = crypto.getRandomValues(new Uint8Array(16));
  return { sal, iteracoes, chave: await derivarChave(senha, sal, iteracoes) };
}

export async function cifrar(sessao, banco) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const dados = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, sessao.chave, enc.encode(JSON.stringify(banco)));
  return {
    app: 'financas',
    formato: 1,
    criadoEm: new Date().toISOString(),
    kdf: { nome: 'PBKDF2', hash: 'SHA-256', iteracoes: sessao.iteracoes, sal: paraBase64(sessao.sal) },
    iv: paraBase64(iv),
    dados: paraBase64(new Uint8Array(dados)),
  };
}

export async function abrir(envelope, senha) {
  const valido = envelope && envelope.app === 'financas' && envelope.formato === 1 &&
    envelope.kdf && typeof envelope.dados === 'string' &&
    Number.isInteger(envelope.kdf.iteracoes) && envelope.kdf.iteracoes >= 1000 && envelope.kdf.iteracoes <= 5000000;
  if (!valido) throw new Error('Este arquivo não é um backup deste app.');
  const sal = deBase64(envelope.kdf.sal);
  const chave = await derivarChave(senha, sal, envelope.kdf.iteracoes);
  let banco;
  try {
    const claro = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deBase64(envelope.iv) }, chave, deBase64(envelope.dados));
    banco = JSON.parse(dec.decode(claro));
  } catch {
    throw new Error('Senha incorreta ou arquivo danificado.');
  }
  if (banco.versao !== 1 || !Array.isArray(banco.lancamentos) || !Array.isArray(banco.responsaveis)) {
    throw new Error('Formato de dados não reconhecido.');
  }
  return { banco, sessao: { sal, iteracoes: envelope.kdf.iteracoes, chave } };
}
