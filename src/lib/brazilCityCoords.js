// Centro aproximado das principais cidades (quando o trabalho não tem GPS).
// Usado pelo mapa e pela "Minha estrada" (km a partir da cidade base do Perfil).
export const CITY_FALLBACK = {
  'São Paulo': [-23.55, -46.63],
  'Rio de Janeiro': [-22.91, -43.17],
  'Salvador': [-12.97, -38.50],
  'Fortaleza': [-3.72, -38.54],
  'Belo Horizonte': [-19.92, -43.93],
  'Manaus': [-3.10, -60.03],
  'Curitiba': [-25.43, -49.27],
  'Recife': [-8.05, -34.88],
  'Belém': [-1.46, -48.49],
  'Goiânia': [-16.69, -49.26],
  'Guarulhos': [-23.45, -46.53],
  'Campinas': [-22.91, -47.06],
  'São Luís': [-2.53, -44.30],
  'Maceió': [-9.67, -35.74],
  'Natal': [-5.79, -35.21],
  'Teresina': [-5.09, -42.80],
  'Campo Grande': [-20.47, -54.62],
  'João Pessoa': [-7.12, -34.85],
  'Aracaju': [-10.92, -37.05],
  'Cuiabá': [-15.60, -56.09],
  'Porto Alegre': [-30.03, -51.22],
  'Vitória': [-20.32, -40.31],
  'Florianópolis': [-27.60, -48.55],
  'Macapá': [0.04, -51.07],
  'Porto Velho': [-8.76, -63.90],
  'Rio Branco': [-9.98, -67.82],
  'Boa Vista': [2.82, -60.67],
  'Palmas': [-10.25, -48.32],
  'São José dos Campos': [-23.18, -45.89],
  'Ribeirão Preto': [-21.18, -47.81],
  'Uberlândia': [-18.91, -48.26],
  'Sorocaba': [-23.50, -47.46],
  'Feira de Santana': [-12.27, -38.97],
  'Joinville': [-26.30, -48.85],
  'Londrina': [-23.30, -51.17],
  'Santos': [-23.96, -46.33],
  'Niterói': [-22.88, -43.10],
  'Pelotas': [-31.77, -52.34],
  'Caxias do Sul': [-29.17, -51.18],
  'Montes Claros': [-16.73, -43.86],
  'Juiz de Fora': [-21.76, -43.35],
  'Foz do Iguaçu': [-25.55, -54.59],
  'Osasco': [-23.53, -46.79],
  'Maringá': [-23.43, -51.94],
  'Mogi das Cruzes': [-23.52, -46.19],
  'Contagem': [-19.93, -44.05],
  'Piracicaba': [-22.73, -47.65],
  'Porto Seguro': [-16.44, -39.06],
  'Macaé': [-22.38, -41.79],
  'Ilhéus': [-14.79, -39.05],
  'Barueri': [-23.51, -46.88],
  'Ananindeua': [-1.37, -48.37],
  'Aparecida de Goiânia': [-16.82, -49.24],
  'São Bernardo do Campo': [-23.69, -46.56],
  'Santo André': [-23.66, -46.53],
  'São José do Rio Preto': [-20.82, -49.38],
  'Cascavel': [-24.96, -53.46],
  'Uberaba': [-19.75, -47.93],
  'Ponta Grossa': [-25.09, -50.16],
  'Caruaru': [-8.28, -35.97],
  'Petrolina': [-9.39, -40.50],
  'Juazeiro do Norte': [-7.21, -39.31],
  'Mossoró': [-5.19, -37.34],
  'Caucaia': [-3.73, -38.66],
  'Anápolis': [-16.33, -48.95],
  'Rondonópolis': [-16.47, -54.64],
  'Ji-Paraná': [-10.88, -61.95],
  'Santarém': [-2.44, -54.71],
  'Imperatriz': [-5.53, -47.47],
  'Camaçari': [-12.70, -38.32],
  'Lauro de Freitas': [-12.90, -38.33],
  'Vitória da Conquista': [-14.87, -40.84],
  'Blumenau': [-26.92, -49.07],
  'Limeira': [-22.56, -47.40],
  'Marabá': [-5.36, -49.12],
  'São José': [-27.61, -48.62],
  'Bauru': [-22.31, -49.07],
  'Franca': [-20.54, -47.40],
  'Presidente Prudente': [-22.12, -51.39],
};

export function stripAccents(value = '') {
  return String(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/** [lat, lng] da cidade pelo nome (sem acento, sem maiúscula) ou null. */
export function lookupCityCoords(cityName) {
  if (!cityName) return null;
  const target = stripAccents(cityName).toLowerCase().trim();
  for (const [name, coords] of Object.entries(CITY_FALLBACK)) {
    if (stripAccents(name).toLowerCase() === target) return coords;
  }
  return null;
}

// Estado de cada cidade da tabela: nomes repetidos em outros estados (ex.: Palmas/PR × Palmas/TO)
// não podem virar a cidade errada (revisão Codex, PR #38).
export const CITY_UF = {
  'São Paulo': 'SP', 'Rio de Janeiro': 'RJ', 'Salvador': 'BA', 'Fortaleza': 'CE', 'Belo Horizonte': 'MG',
  'Manaus': 'AM', 'Curitiba': 'PR', 'Recife': 'PE', 'Belém': 'PA', 'Goiânia': 'GO', 'Guarulhos': 'SP',
  'Campinas': 'SP', 'São Luís': 'MA', 'Maceió': 'AL', 'Natal': 'RN', 'Teresina': 'PI', 'Campo Grande': 'MS',
  'João Pessoa': 'PB', 'Aracaju': 'SE', 'Cuiabá': 'MT', 'Porto Alegre': 'RS', 'Vitória': 'ES',
  'Florianópolis': 'SC', 'Macapá': 'AP', 'Porto Velho': 'RO', 'Rio Branco': 'AC', 'Boa Vista': 'RR',
  'Palmas': 'TO', 'São José dos Campos': 'SP', 'Ribeirão Preto': 'SP', 'Uberlândia': 'MG', 'Sorocaba': 'SP',
  'Feira de Santana': 'BA', 'Joinville': 'SC', 'Londrina': 'PR', 'Santos': 'SP', 'Niterói': 'RJ',
  'Pelotas': 'RS', 'Caxias do Sul': 'RS', 'Montes Claros': 'MG', 'Juiz de Fora': 'MG', 'Foz do Iguaçu': 'PR',
  'Osasco': 'SP', 'Maringá': 'PR', 'Mogi das Cruzes': 'SP', 'Contagem': 'MG', 'Piracicaba': 'SP',
  'Porto Seguro': 'BA', 'Macaé': 'RJ', 'Ilhéus': 'BA', 'Barueri': 'SP', 'Ananindeua': 'PA',
  'Aparecida de Goiânia': 'GO', 'São Bernardo do Campo': 'SP', 'Santo André': 'SP', 'São José do Rio Preto': 'SP',
  'Cascavel': 'PR', 'Uberaba': 'MG', 'Ponta Grossa': 'PR', 'Caruaru': 'PE', 'Petrolina': 'PE',
  'Juazeiro do Norte': 'CE', 'Mossoró': 'RN', 'Caucaia': 'CE', 'Anápolis': 'GO', 'Rondonópolis': 'MT',
  'Ji-Paraná': 'RO', 'Santarém': 'PA', 'Imperatriz': 'MA', 'Camaçari': 'BA', 'Lauro de Freitas': 'BA',
  'Vitória da Conquista': 'BA', 'Blumenau': 'SC', 'Limeira': 'SP', 'Marabá': 'PA', 'São José': 'SC',
  'Bauru': 'SP', 'Franca': 'SP', 'Presidente Prudente': 'SP',
};

/** Igual a lookupCityCoords, mas com o estado: só aceita a cidade da tabela se o estado bate. */
export function lookupCityCoordsInState(cityName, uf) {
  if (!cityName) return null;
  const target = stripAccents(cityName).toLowerCase().trim();
  for (const [name, coords] of Object.entries(CITY_FALLBACK)) {
    if (stripAccents(name).toLowerCase() !== target) continue;
    if (uf && CITY_UF[name] && CITY_UF[name] !== String(uf).toUpperCase()) return null;
    return coords;
  }
  return null;
}
