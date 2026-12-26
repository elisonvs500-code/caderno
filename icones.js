// Ícones de linha desenhados no próprio app (nada é baixado de fora).
const DESENHOS = {
  pergunta: 'M21 11.5a8.5 8 0 01-8.5 8c-1.3 0-2.600-.3-3.700-.8L3 20l1.500-4.500A7.700 7.700 0 014 11.500a8.500 8 0 0117 0zM10 9.500a2.500 2.300 0 013.500-1.800c1.800 1 .9 2.600-1 3.300v1M12.500 15h.01',
  painel: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  lista: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01',
  calendario: 'M5 5h14a2 2 0 012 2v12a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2zM3 10h18M8 3v4M16 3v4',
  tendencia: 'M3 17l6-6 4 4 8-8M15 7h6v6',
  ajustes: 'M4 7h9M17 7h3M4 17h3M11 17h9M13 7a2 2 0 104 0 2 2 0 10-4 0M7 17a2 2 0 104 0 2 2 0 10-4 0',
  cadeado: 'M7 11h10a2 2 0 012 2v6a2 2 0 01-2 2H7a2 2 0 01-2-2v-6a2 2 0 012-2zM8 11V8a4 4 0 018 0v3',
  entrada: 'M12 3v12M7 10l5 5 5-5M4 17v2a2 2 0 002 2h12a2 2 0 002-2v-2',
  saida: 'M12 15V3M7 8l5-5 5 5M4 17v2a2 2 0 002 2h12a2 2 0 002-2v-2',
  relogio: 'M3 12a9 9 0 1018 0 9 9 0 10-18 0M12 7v5l3 2',
  cofrinho: 'M5 11a7 6 0 0112-2l3-1v4l2 1v3h-2a7 7 0 01-2 2v2h-3v-1h-4v1H8v-2a6 6 0 01-3-5zM3 11c0 1.500 1 2 2 2M10 8h4M16.5 12h.01',
  alerta: 'M12 4l9 16H3zM12 10v4M12 17h.01',
  lampada: 'M9 18h6M10 21h4M12 3a6 6 0 00-4 10.500c.8.800 1 1.500 1 2.500h6c0-1 .2-1.700 1-2.500A6 6 0 0012 3z',
  sobe: 'M7 17L17 7M9 7h8v8',
  desce: 'M7 7l10 10M17 9v8H9',
  mais: 'M12 5v14M5 12h14',
  repetir: 'M17 3l3 3-3 3M20 6H8a4 4 0 00-4 4v1M7 21l-3-3 3-3M4 18h12a4 4 0 004-4v-1',
  esquerda: 'M15 5l-7 7 7 7',
  direita: 'M9 5l7 7-7 7',
  baixo: 'M6 9l6 6 6-6',
  certo: 'M5 13l4 4L19 7',
  alvo: 'M3 12a9 9 0 1018 0 9 9 0 10-18 0M8 12a4 4 0 108 0 4 4 0 10-8 0M12 12h.01',
  escudo: 'M12 3l8 3v5c0 5-3.500 8.500-8 10-4.500-1.500-8-5-8-10V6zM9 12l2 2 4-4',
  nuvem: 'M7 18h10a4 4 0 00.5-7.970A6 6 0 006 9.500 4.300 4.300 0 007 18z',
  lixo: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  paleta: 'M12 3a9 9 0 100 18c1.500 0 2-1 1.500-2s0-2.500 1.500-2.500h2.500a3.500 3.500 0 003.500-3.500c0-5.500-4-10-9-10zM7.500 12h.01M9.500 7.500h.01M14.500 7.500h.01',
  pessoas: 'M6 8a3 3 0 106 0 3 3 0 10-6 0M3 20c0-3.500 2.500-5.500 6-5.500s6 2 6 5.500M15.500 5.200a3 3 0 010 5.600M17.500 14.800c2.200.700 3.500 2.500 3.500 5.200',
  exemplo: 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5',
  info: 'M3 12a9 9 0 1018 0 9 9 0 10-18 0M12 11v6M12 7.500h.01',
  raio: 'M13 3L5 14h6l-1 7 8-11h-6z',
  gota: 'M12 3c4 4.500 6 7.800 6 11a6 6 0 01-12 0c0-3.200 2-6.500 6-11z',
  wifi: 'M2.500 9a14 14 0 0119 0M6 13a9 9 0 0112 0M9.500 16.500a4 4 0 015 0M12 20h.01',
  telefone: 'M8 3h8a2 2 0 012 2v14a2 2 0 01-2 2H8a2 2 0 01-2-2V5a2 2 0 012-2zM11 18h2',
  cartao: 'M5 5h14a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2zM3 10h18M7 15h4',
  estudo: 'M2 9l10-5 10 5-10 5zM6 11.500V16c3.500 3 8.500 3 12 0v-4.500M22 9v6',
  carro: 'M5 16h14M5 16v3M19 16v3M4 16v-4l2-5.500h12l2 5.500v4zM4 12h16M7.500 14h.01M16.500 14h.01',
  coracao: 'M12 20C6 16 3 12.500 3 9a4.500 4.500 0 019-1.500A4.500 4.500 0 0121 9c0 3.500-3 7-9 11z',
  maleta: 'M5 8h14a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2v-8a2 2 0 012-2zM9 8V5h6v3M3 13h18',
  casa: 'M3 11l9-7 9 7M5 10v10h14V10M10 20v-6h4v6',
  cama: 'M3 6v13M3 15h18v4M3 11h15a3 3 0 013 3v1M7 11V9h4v2',
  aviao: 'M10 13L3 11l2-2 7 1 5-6c2-1.500 4 .500 2.500 2.500l-5 6 1 7-2 2-3-7-3.500 2v3L5 21l-.500-3.500L1 17l1.500-2h3z',
  saude: 'M9 4h6v5h5v6h-5v5H9v-5H4V9h5z',
  roupa: 'M8 4L3 7l2 4 2-1v10h10V10l2 1 2-4-5-3c-1 3-7 3-8 0z',
  compras: 'M3 4h2l2.500 11h11L21 7H6M9 20h.01M17 20h.01',
  moeda: 'M3 12a9 9 0 1018 0 9 9 0 10-18 0M15 9c-.500-1-1.500-1.500-3-1.500-1.700 0-3 .900-3 2.200 0 3 6 1.600 6 4.600 0 1.300-1.300 2.200-3 2.200-1.500 0-2.700-.600-3.200-1.700M12 5.500v13',
  etiqueta: 'M3 12V4h8l10 10-7 7zM7.500 8h.01',
};

export function icone(nome, classe = 'ico') {
  const ns = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(ns, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('class', classe);
  s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(ns, 'path');
  p.setAttribute('d', DESENHOS[nome] || DESENHOS.etiqueta);
  s.append(p);
  return s;
}

// O ícone da conta é escolhido pelo nome. Sem palavra conhecida, usa um genérico.
const PALAVRAS = [
  [/salario|adiantamento|13o|ferias remuneradas|renda|pro-labore/, 'maleta'],
  [/energia|\bluz\b/, 'raio'], [/agua/, 'gota'], [/internet|wi-?fi/, 'wifi'], [/celular|telefone|vivo|claro|tim\b/, 'telefone'],
  [/cartao|nubank|fatura/, 'cartao'], [/faculdade|escola|curso|mensalidade/, 'estudo'],
  [/carro|ipva|combustivel|gasolina|seguro|oficina/, 'carro'], [/dizimo|oferta|doacao/, 'coracao'],
  [/cama|colchao/, 'cama'], [/sofa|quarto|planejado|aluguel|condominio|casa|movel|moveis|iptu/, 'casa'],
  [/passagem|passagens|viagem|ferias/, 'aviao'], [/dentista|medico|farmacia|saude|exame|consulta|academia/, 'saude'],
  [/roupa|calcado/, 'roupa'], [/mercado|supermercado|compra|feira/, 'compras'],
];

export function iconeDe(descricao, tipo) {
  const texto = String(descricao).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  return PALAVRAS.find(([padrao]) => padrao.test(texto))?.[1] || (tipo === 'receita' ? 'moeda' : 'etiqueta');
}

export function iconeDoAporte(tipo) {
  if (/bitcoin|cripto/i.test(tipo)) return 'moeda';
  if (/previd/i.test(tipo)) return 'escudo';
  if (/a[cç][oõ]es|etf|fundo|fii/i.test(tipo)) return 'tendencia';
  return 'cofrinho';
}
