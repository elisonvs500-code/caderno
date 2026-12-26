// Regras de dados, sem acesso à tela. Nenhum nome ou valor pessoal fica no código.

export const VERSAO = '0.13.0';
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
    fixas: (banco.fixas || []).map(f => ({ ...f, responsavel: nomes[banco.responsaveis.indexOf(f.responsavel)] })),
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

// ---------- Contas fixas ----------

const FIM_PARCELA = /\s*-?\s*(\d{1,3})\s*\/\s*(\d{1,3})\s*$/;
const indice = x => x.ano * 12 + x.mes - 1;
export const semParcela = descricao => String(descricao).replace(FIM_PARCELA, '').trim();
export const chaveNome = descricao => semParcela(descricao).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR');
export const chaveFixa = l => `${l.responsavel}|${l.tipo}|${chaveNome(l.descricao)}`;

export function lerParcela(l) {
  const m = String(l.descricao).match(FIM_PARCELA);
  if (!m) return null;
  const numero = Number(m[1]), total = Number(m[2]);
  return numero >= 1 && total >= 2 && numero <= total ? { numero, total, ano: l.ano, mes: l.mes } : null;
}

const molde = l => ({ chave: chaveFixa(l), descricao: semParcela(l.descricao), tipo: l.tipo, responsavel: l.responsavel, parcela: lerParcela(l) });

// Candidatas tiradas do que já foi lançado. "marcada" é só a sugestão inicial; quem decide é a pessoa.
export function sugerirFixas(banco) {
  const vivos = banco.lancamentos.filter(l => !l.excluidoEm);
  if (!vivos.length) return [];
  const ultimoDe = nome => Math.max(...vivos.filter(l => l.responsavel === nome).map(indice));
  const grupos = new Map();
  for (const l of vivos) {
    const g = grupos.get(chaveFixa(l)) || { meses: new Set(), ultimo: l };
    g.meses.add(indice(l));
    if (indice(l) >= indice(g.ultimo)) g.ultimo = l;
    grupos.set(chaveFixa(l), g);
  }
  return [...grupos.values()].map(g => {
    const m = molde(g.ultimo);
    // Parcela só está em curso se apareceu no último mês lançado por aquela pessoa.
    const atraso = ultimoDe(m.responsavel) - indice(g.ultimo);
    const marcada = m.parcela ? atraso === 0 && m.parcela.numero < m.parcela.total : atraso <= 2 && g.meses.size >= 4;
    return { ...m, meses: g.meses.size, marcada };
  });
}

export function definirFixas(banco, lista) {
  const fixas = lista.map(({ chave, descricao, tipo, responsavel, parcela }) =>
    ({ id: (banco.fixas || []).find(f => f.chave === chave)?.id || crypto.randomUUID(), chave, descricao, tipo, responsavel, parcela }));
  return { ...banco, fixas };
}

export function ehFixa(banco, lancamento) {
  return (banco.fixas || []).some(f => f.chave === chaveFixa(lancamento));
}

export function ligarFixa(banco, lancamento, ligada) {
  const chave = chaveFixa(lancamento);
  const resto = (banco.fixas || []).filter(f => f.chave !== chave);
  if (!ligada) return { ...banco, fixas: resto };
  const antiga = (banco.fixas || []).find(f => f.chave === chave);
  const nova = molde(lancamento);
  return { ...banco, fixas: [...resto, { ...nova, id: antiga?.id || crypto.randomUUID(), parcela: nova.parcela || antiga?.parcela || null }] };
}

// Contas fixas que ainda não têm lançamento no mês. Parcelas param na última.
export function faltandoNoMes(banco, ano, mes) {
  const alvo = indice({ ano, mes });
  const vivos = banco.lancamentos.filter(l => !l.excluidoEm);
  const lancadas = new Set(vivos.filter(l => indice(l) === alvo).map(chaveFixa));
  return (banco.fixas || []).flatMap(f => {
    if (lancadas.has(f.chave)) return [];
    let nome = f.descricao;
    if (f.parcela) {
      const numero = f.parcela.numero + alvo - indice(f.parcela);
      if (numero < 1 || numero > f.parcela.total) return [];
      nome = `${f.descricao} ${numero}/${f.parcela.total}`;
    }
    const antes = vivos.filter(l => chaveFixa(l) === f.chave && indice(l) < alvo).sort((a, b) => indice(b) - indice(a))[0];
    return [{ ...f, nome, ultimo: antes ? antes.valor : null }];
  });
}

export function lancarFixa(banco, id, ano, mes, valor) {
  const f = faltandoNoMes(banco, ano, mes).find(x => x.id === id);
  if (!f) throw new Error('Essa conta já foi lançada neste mês.');
  return salvarLancamento(banco, { tipo: f.tipo, descricao: f.nome, valor, responsavel: f.responsavel, ano, mes, status: 'pendente' });
}

// ---------- Observações ----------

// Comparações simples com os meses anteriores do mesmo ano. Não são previsão nem conselho.
export function observacoes(banco, ano, mes, responsavel = null) {
  const meus = x => x.ano === ano && (!responsavel || x.responsavel === responsavel);
  const despesas = banco.lancamentos.filter(l => !l.excluidoEm && l.tipo === 'despesa' && meus(l));
  const doMesAtual = despesas.filter(l => l.mes === mes);
  const soma = lista => lista.reduce((s, x) => s + x.valor, 0);
  const nomeMes = MESES[mes - 1].toLocaleLowerCase('pt-BR');
  const frases = [];
  const falta = faltandoNoMes(banco, ano, mes).filter(f => !responsavel || f.responsavel === responsavel).length;
  if (falta) frases.push(`Ainda ${falta === 1 ? 'falta 1 conta fixa' : `faltam ${falta} contas fixas`} para lançar em ${nomeMes}.`);
  if (!doMesAtual.length) return [...frases, `Nenhuma despesa lançada em ${nomeMes}.`];

  const total = soma(doMesAtual);
  const anteriores = [...new Set(despesas.filter(l => l.mes < mes).map(l => l.mes))];
  if (anteriores.length) {
    const media = soma(despesas.filter(l => l.mes < mes)) / anteriores.length;
    const dif = Math.round(100 * (total - media) / media);
    frases.push(`Despesas lançadas em ${nomeMes}: ${formatarValor(total)}, ${dif === 0 ? 'na média' : `${Math.abs(dif)}% ${dif > 0 ? 'acima' : 'abaixo'} da média`} dos meses anteriores.`);
  } else {
    frases.push(`Despesas lançadas em ${nomeMes}: ${formatarValor(total)}.`);
  }

  // Item a item: só o que variou mais de R$ 20 e mais de 10% sobre a média dos meses em que apareceu.
  const variacoes = [...new Set(doMesAtual.map(l => chaveNome(l.descricao)))].flatMap(chave => {
    const antes = despesas.filter(l => l.mes < mes && chaveNome(l.descricao) === chave);
    const meses = new Set(antes.map(l => l.mes)).size;
    if (meses < 2) return [];
    const agora = doMesAtual.filter(l => chaveNome(l.descricao) === chave);
    const media = soma(antes) / meses, valor = soma(agora), dif = valor - media;
    return Math.abs(dif) >= 2000 && Math.abs(dif) >= media / 10 ? [{ nome: semParcela(agora[0].descricao), valor, dif }] : [];
  });
  const maiores = sinal => variacoes.filter(v => v.dif * sinal > 0).sort((a, b) => (b.dif - a.dif) * sinal);
  for (const v of maiores(1).slice(0, 2)) frases.push(`Você está gastando mais em ${v.nome}: ${formatarValor(v.valor)}, ${formatarValor(Math.round(v.dif))} acima da média.`);
  for (const v of maiores(-1).slice(0, 1)) frases.push(`Está gastando menos em ${v.nome}: ${formatarValor(v.valor)}, ${formatarValor(Math.round(-v.dif))} abaixo da média.`);

  const maior = [...doMesAtual].sort((a, b) => b.valor - a.valor)[0];
  if (total) frases.push(`Maior despesa: ${semParcela(maior.descricao)}, ${Math.round(100 * maior.valor / total)}% do mês.`);
  const pendentes = doMesAtual.filter(l => l.status === 'pendente');
  if (pendentes.length) frases.push(`A pagar: ${pendentes.length} ${pendentes.length === 1 ? 'conta' : 'contas'}, ${formatarValor(soma(pendentes))}.`);
  return frases;
}

// ---------- Orçamento e investimentos ----------

export const MODALIDADES = ['Tesouro Selic', 'Tesouro IPCA+', 'Tesouro Prefixado', 'CDB', 'LCI / LCA', 'Caixinha / conta remunerada',
  'Poupança', 'Previdência Privada', 'Fundos de investimento', 'Ações', 'Fundos imobiliários (FIIs)', 'ETFs', 'Bitcoin', 'Outras criptomoedas'];

const anoValido = a => Number.isInteger(a) && a >= 2000 && a <= 2100;
const valorValido = v => Number.isSafeInteger(v) && v >= 0;
const dozeValores = v => Array.isArray(v) && v.length === 12 && v.every(valorValido);

// Cria ou altera. Devolve um banco novo.
function gravarItem(lista, id, dados) {
  return id ? lista.map(x => (x.id === id ? { ...x, ...dados } : x)) : [...lista, { id: crypto.randomUUID(), ...dados }];
}

export function salvarOrcamento(banco, d) {
  const item = { tipo: d.tipo, descricao: String(d.descricao || '').trim(), responsavel: d.responsavel, ano: d.ano, valores: d.valores };
  if (item.tipo !== 'receita' && item.tipo !== 'despesa') throw new Error('Escolha Receita ou Despesa.');
  if (!item.descricao) throw new Error('Informe a descrição.');
  if (!banco.responsaveis.includes(item.responsavel)) throw new Error('Escolha o responsável.');
  if (!anoValido(item.ano)) throw new Error('Informe o ano.');
  if (!dozeValores(item.valores)) throw new Error('Confira os valores dos meses, como 150,00.');
  return { ...banco, orcamento: gravarItem(banco.orcamento || [], d.id, item) };
}

export function excluirOrcamento(banco, id) {
  return { ...banco, orcamento: (banco.orcamento || []).filter(o => o.id !== id) };
}

// Apaga o orçamento de um ano (só de um responsável, se informado). Os outros anos não mudam.
export function apagarOrcamento(banco, ano, responsavel) {
  return { ...banco, orcamento: (banco.orcamento || []).filter(o => o.ano !== ano || (!!responsavel && o.responsavel !== responsavel)) };
}

// Copia os itens de um ano para outro que ainda está vazio. O ano de origem não muda.
export function copiarOrcamento(banco, de, para) {
  const atual = banco.orcamento || [];
  if (atual.some(o => o.ano === para)) throw new Error(`O orçamento de ${para} já tem itens.`);
  const copias = atual.filter(o => o.ano === de).map(({ demo, ...o }) => ({ ...o, id: crypto.randomUUID(), ano: para, valores: [...o.valores] }));
  return { ...banco, orcamento: [...atual, ...copias] };
}

export function salvarAporte(banco, d) {
  const item = { modalidade: String(d.modalidade || '').trim(), instituicao: String(d.instituicao || '').trim(), ano: d.ano, mes: d.mes, valor: d.valor };
  if (!item.modalidade) throw new Error('Escolha o tipo de investimento.');
  if (!anoValido(item.ano)) throw new Error('Informe o ano.');
  if (!Number.isInteger(item.mes) || item.mes < 1 || item.mes > 12) throw new Error('Escolha o mês.');
  if (!valorValido(item.valor) || item.valor === 0) throw new Error('Informe um valor válido, como 150,00.');
  return { ...banco, aportes: gravarItem(banco.aportes || [], d.id, item) };
}

export function excluirAporte(banco, id) {
  return { ...banco, aportes: (banco.aportes || []).filter(a => a.id !== id) };
}

export function definirMetas(banco, ano, valores) {
  if (!anoValido(ano) || !dozeValores(valores)) throw new Error('Confira os valores dos meses, como 150,00.');
  const outras = (banco.metas || []).filter(m => m.ano !== ano);
  const novas = valores.flatMap((valor, i) => (valor ? [{ id: crypto.randomUUID(), ano, mes: i + 1, valor }] : []));
  return { ...banco, metas: [...outras, ...novas] };
}

// ---------- Repetir o mês anterior ----------

// O que existe no mês anterior e ainda não foi lançado neste. Parcelas avançam e param na última.
export function paraRepetir(banco, ano, mes) {
  const alvo = ano * 12 + mes;
  const vivos = banco.lancamentos.filter(l => !l.excluidoEm);
  const jaTem = new Map();
  for (const l of vivos.filter(x => x.ano * 12 + x.mes === alvo)) jaTem.set(chaveFixa(l), (jaTem.get(chaveFixa(l)) || 0) + 1);
  return vivos.filter(l => l.ano * 12 + l.mes === alvo - 1).flatMap(l => {
    const chave = chaveFixa(l);
    // Nomes repetidos no mesmo mês são contados: cada lançamento deste mês cobre um do anterior.
    if (jaTem.get(chave)) { jaTem.set(chave, jaTem.get(chave) - 1); return []; }
    let descricao = l.descricao;
    const parcela = lerParcela(l);
    if (parcela) {
      if (parcela.numero >= parcela.total) return [];
      descricao = `${semParcela(l.descricao)} ${parcela.numero + 1}/${parcela.total}`;
    }
    return [{ origem: l.id, tipo: l.tipo, responsavel: l.responsavel, descricao, valor: l.valor, parcela: !!parcela }];
  });
}

// Lança como pendentes os itens escolhidos ([{ origem, valor }]). Repetir de novo não duplica.
export function repetirLancamentos(banco, ano, mes, escolhidos) {
  const disponiveis = new Map(paraRepetir(banco, ano, mes).map(c => [c.origem, c]));
  return escolhidos.reduce((b, e) => {
    const c = disponiveis.get(e.origem);
    if (!c) return b;
    disponiveis.delete(e.origem);
    return salvarLancamento(b, { tipo: c.tipo, descricao: c.descricao, valor: e.valor, responsavel: c.responsavel, mes, ano, status: 'pendente' });
  }, banco);
}

// ---------- Ordenação ----------

export const ORDENS = [['az', 'A–Z'], ['maior', 'Maior valor'], ['menor', 'Menor valor']];

// Sem ordem escolhida, a lista fica como veio. Empates por valor saem em ordem alfabética.
export function ordenar(lista, ordem, nome, valor) {
  const az = (a, b) => nome(a).localeCompare(nome(b), 'pt-BR');
  if (ordem === 'az') return [...lista].sort(az);
  if (ordem !== 'maior' && ordem !== 'menor') return [...lista];
  const sentido = ordem === 'maior' ? -1 : 1;
  return [...lista].sort((a, b) => sentido * (valor(a) - valor(b)) || az(a, b));
}
