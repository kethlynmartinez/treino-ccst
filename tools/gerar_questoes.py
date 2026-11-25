"""Gera `js/questoes.js` a partir da apostila (HTML) na raiz do projeto.

Uso (na raiz do projeto):  python tools/gerar_questoes.py
- Le as 239 questoes da apostila (enunciados e alternativas sao transcritos sem alteracao).
- Associa cada questao ao tema (secao) da apostila.
- Define o formato interativo de cada questao e o gabarito (conforme a resolucao da apostila).
- Converte os flashcards (questoes abertas) em verdadeiro/falso.
- Limpa o texto das justificativas e monta os sets de 46 questoes.
"""
import html
import json
import os
import random
import re
import unicodedata

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APOSTILA = os.path.join(RAIZ, 'Apostila completa CCST Cybersecurity 100-160.html')
SAIDA = os.path.join(RAIZ, 'js', 'questoes.js')
TAM_SET = 46


# ----------------------------------------------------------------- utilitarios
def txt(x):
    x = re.sub(r'<br\s*/?>', '\n', x)
    x = re.sub(r'<[^>]+>', '', x)
    return html.unescape(x).strip()


def norm(x):
    x = unicodedata.normalize('NFD', x.lower())
    x = ''.join(c for c in x if unicodedata.category(c) != 'Mn')
    return re.sub(r'[^a-z0-9]+', ' ', x).strip()


def cap(x):
    x = x.strip()
    return x[:1].upper() + x[1:] if x else x


# ----------------------------------------------------------------- leitura
s = open(APOSTILA, encoding='utf-8').read()
corpo = s[s.find('<body>'):]

# temas = secoes H3 da apostila; capitulos = H2
temas, capitulos, tema_de = [], [], {}
cap_atual = tema_atual = None
for m in re.finditer(r'<(h2|h3)[^>]*>(.*?)</\1>|<article class="question" id="([^"]+)"', corpo, re.S):
    if m.group(1) == 'h2':
        t = txt(m.group(2))
        if re.match(r'\d+\.', t):
            capitulos.append(t); cap_atual = len(capitulos) - 1
    elif m.group(1) == 'h3':
        temas.append({'nome': txt(m.group(2)), 'cap': cap_atual}); tema_atual = len(temas) - 1
    else:
        tema_de[m.group(3)] = tema_atual

arts = re.findall(r'<article class="question"(.*?)</article>', s, re.S)
base = []
for a in arts:
    qid = re.search(r'id="([^"]+)"', a).group(1)
    ol = re.search(r'<ol[^>]*class="alternativas"[^>]*>(.*?)</ol>', a, re.S)
    sol = re.search(r'<div class="solution">(.*?)</div></details>', a, re.S).group(1)
    base.append(dict(
        id=qid,
        titulo=txt(re.search(r'<h5>(.*?)</h5>', a, re.S).group(1)),
        fonte=txt(re.search(r'<p class="source">(.*?)</p>', a, re.S).group(1)),
        enunciado=txt(re.search(r'<p class="prompt">(.*?)</p>', a, re.S).group(1)),
        alts=[txt(x) for x in re.findall(r'<li>(.*?)</li>', ol.group(1), re.S)] if ol else [],
        sol=sol))
assert len(base) == 239


# ----------------------------------------------------------------- justificativas
def paragrafos(sol_html):
    """[(rotulo, texto)] dos <p> da resolucao."""
    out = []
    for p in re.findall(r'<p[^>]*>(.*?)</p>', sol_html, re.S):
        m = re.match(r'\s*<strong>(.*?)</strong>(.*)', p, re.S)
        out.append((txt(m.group(1)), txt(m.group(2))) if m else ('', txt(p)))
    return out


RUIDO = [
    (r'—\s*Resolução comentada ALTERNATIVA CORRETA\s*\|\s*', ''),
    (r'\b(?:Essa|Esta) (?:resposta|afirmação|opção) (?:está correta|é correta|é verdadeira)[,.]?\s*(?:porque|pois|uma vez que|já que),?\s*', ''),
    (r'\b(?:Essa|Esta) (?:resposta|afirmação|opção) (?:está correta|é correta)\.\s*', ''),
    (r'\b(?:Essa|Esta) (?:resposta|afirmação|opção) (?:está|é) incorreta[,.]?\s*(?:(?:porque|pois),?\s*)?', '[incorreta] '),
    (r'\b(?:Essa|Esta) (?:resposta|afirmação|opção) é Sim\s*(?:porque|pois),?\s*', ''),
    (r'\b(?:Essa|Esta) (?:resposta|afirmação|opção) é Não\s*(?:porque|pois),?\s*', ''),
    (r'\b(?:Essa|Esta) afirmação (?:não )?é um motivo válido para implementar técnicas de segurança,?\s*(?:porque|pois),?\s*', ''),
    (r'\bA resposta está correta\.?\s*', ''),
    (r'\bPor que está correta\.\s*', ''),
    (r'\bA afirmação é (?:verdadeira|falsa)(?:[.,]|\s+(?:porque|pois))\s*', ''),
]
CORRECOES = [('nome de dominio', 'nome de domínio')]

PAR_RE = re.compile(
    r'A resposta correta para\s+[“"]?\s*([^“"”]{1,90}?)\s*[”"]?\s+é:?\s+[“"]([^“"”]*)[”"]\.?'
    r'(?:,\s*(?:pois|porque)\s+([^.]*\.))?')


def limpar_trecho(t):
    for pad, rep in RUIDO:
        t = re.sub(pad, rep, t)
    t = re.sub(r'\s+', ' ', t).strip()
    t = re.sub(r'\s+([.,;:])(?=\s|$)', r'\1', t)
    t = re.sub(r'^(.{3,100}?)\s+\1(?=\s)', r'\1', t)   # 'X X ...' (eco duplicado do rotulo)
    for a, b in CORRECOES:
        t = t.replace(a, b)
    return t


def sem_pares(t):
    """Em questoes de relacionar: remove 'A resposta correta para X e Y' (ja mostrado nos pares),
    mantendo apenas a razao que a apostila acrescenta."""
    def troca(m):
        return f'{m.group(1).strip()}: {m.group(3).strip()} ' if m.group(3) else ''
    return re.sub(r'\s+', ' ', PAR_RE.sub(troca, t)).strip()


def cortar_prefixo(texto, alvo):
    """Se `texto` comeca com `alvo` (comparando sem acentos/pontuacao), devolve o resto; senao None."""
    na = norm(alvo)
    if not na:
        return None
    for end in range(1, min(len(texto), len(alvo) + 30) + 1):
        if norm(texto[:end]) == na:
            resto = texto[end:]
            if resto and resto[0].isalnum():
                continue
            seguinte = resto.lstrip(' ')[:1]
            # eco so vale se seguido de ':' / '.' / fim ou de nova frase (maiuscula); minuscula = a frase continua
            if seguinte and not (seguinte in ':.;' or seguinte.isupper() or seguinte.isdigit()):
                return None
            return resto.lstrip(' :.;,-–—')
    return None


def dividir_itens(t):
    """Separa 'Item: razao. Item2: razao2.' em partes quando ha varios itens rotulados."""
    return [x.strip() for x in re.split(r'(?<=[.!?])\s+(?=[A-ZÀ-Ú0-9"“][^.:!?]{0,150}:\s)', t) if x.strip()]


def processar(razoes, ecos=(), rot_fn=None):
    """Aplica as regras de limpeza, remove repeticoes e junta itens com a mesma justificativa."""
    partes = []
    for r in razoes:
        r = limpar_trecho(r)
        for _ in range(3):  # elimina o eco da resposta no inicio
            achou = False
            for eco in sorted(ecos, key=len, reverse=True):
                c = cortar_prefixo(r, eco)
                if c is not None and c != r:
                    r = c; achou = True; break
            if not achou:
                break
        r = re.sub(r'^[\s.:;,]+', '', r)
        for p in (dividir_itens(r) or [r]):
            p = p.strip()
            if not p or p.endswith(':'):
                continue
            m = re.match(r'^([^:]{1,140}?)\s*:\s+(.+)$', p)
            if m:
                rot, raz = m.group(1), m.group(2)
                incorreta = raz.startswith('[incorreta]')
                raz = raz.replace('[incorreta] ', '').strip()
                rot = re.sub(r'\s*\((?:Sim|Não|incorreta)\)$', '', rot)
                if rot_fn:
                    rot = rot_fn(rot)
                partes.append([rot, raz, incorreta])
            else:
                partes.append([None, cap(p.replace('[incorreta] ', '')), False])
    # junta rotulos com a mesma razao; descarta razoes repetidas
    final, idx = [], {}
    for rot, raz, inc in partes:
        k = norm(raz)
        if not k:
            continue
        if k in idx:
            alvo = final[idx[k]]
            if rot and alvo[0] and rot not in alvo[0].split(' | '):
                alvo[0] += ' | ' + rot
            continue
        idx[k] = len(final)
        final.append([rot, raz, inc])
    out = []
    for rot, raz, inc in final:
        if rot is None:
            out.append(raz)
        else:
            labs = rot.split(' | ')
            lab = ', '.join(labs[:-1]) + ' e ' + labs[-1] if len(labs) > 1 else labs[0]
            if inc and not rot_fn:
                lab += ' (incorreta)'
            out.append(f'{lab}: {raz}')
    return out


def explicacao(sol_html):
    """(resposta_da_apostila, [paragrafos de justificativa], nota_de_revisao)."""
    resposta, razoes, nota = None, [], None
    for rot, t in paragrafos(sol_html):
        if rot.startswith('Nota de revisão'):
            nota = t
        elif rot == 'Resposta esperada.':
            resposta = t
        elif rot in ('Por que está correta.', 'Por que está correta', 'Resposta e justificativa.', ''):
            razoes.append(t)
        else:  # net-*: o proprio rotulo e a resposta
            resposta = rot.rstrip('.')
            if t:
                razoes.append(t)
    return resposta, razoes, nota


# ----------------------------------------------------------------- gabaritos e formatos
# Gabaritos conferidos manualmente (indices 0-based) conforme o texto da resolucao da apostila
GAB_MANUAL = {'q177': [0, 2], 'q54': [0, 3, 4], 'q69': [2], 'q125': [0, 2], 'q13': [3], 'q80': [0, 2],
              'q197': [0, 3], 'q97': [2], 'q22': [0, 4, 5], 'q1': [1, 3], 'q60': [0, 2], 'q64': [3],
              'q120': [0, 3], 'q94': [2], 'q10': [0, 2], 'q19': [0, 1, 4], 'q38': [0, 3, 4], 'q30': [1, 3],
              'q166': [1, 2], 'q12': [1, 3, 4], 'q8': [3], 'q92': [1]}

# Completar uma lacuna: as opcoes listadas no enunciado viram alternativas
SINGLE = {'q7': (['risco', 'cryptoworm', 'ataque de ransomware', 'exploração'], 0),
          'q35': (['ameaça', 'vulnerabilidade', 'exploração', 'rootkit'], 0),
          'q129': (['Explorações', 'Ameaças', 'Malware', 'Riscos'], 0),
          'q178': (['PowerShell', 'Escalonamento de privilégio', 'Serviço de Atualização do Servidor',
                    'Restauração do Sistema Windows'], 1),
          'q50': (['Um firewall', 'Teste de penetração', 'Spyware', 'Testes de sistema'], 1),
          'q179': (['verificação de porta', 'phishing', 'mapeamento de rede', 'verificação de vírus'], 0),
          'q82': (['Reconhecimento ativo', 'Verificação de vulnerabilidades', 'Teste de vulnerabilidade'], None)}

# Completar varias lacunas: (linha de opcoes do enunciado, opcoes por lacuna, indice correto por lacuna)
FILL = {'q75': ('cavalo de tróia / vírus / worm', [['cavalo de tróia', 'vírus', 'worm']] * 3, [2, 1, 0]),
        'q152': ('impressão digital / Túnel de ICMP / smurf / teardrop',
                 [['impressão digital', 'Túnel de ICMP', 'smurf', 'teardrop']] * 3, [2, 0, 3]),
        'q163': ('DHCP: estouro de buffer / MitM / falsificação / starvation DNS: amplificação / sequestro / envenenamento / túnel',
                 [['estouro de buffer', 'MitM', 'falsificação', 'starvation']] * 2 +
                 [['amplificação', 'sequestro', 'envenenamento', 'túnel']] * 2, [2, 3, 0, 1]),
        'q26': ('contêineres / hipervisores / máquinas virtuais', [['contêineres', 'hipervisores', 'máquinas virtuais']] * 3, [2, 0, 1]),
        'q33': ('comunidade / híbrida / privada / pública', [['comunidade', 'híbrida', 'privada', 'pública']] * 3, [0, 2, 1])}

# Tabelas Sim/Nao (0 = Sim, 1 = Nao)
YN = {'q18': [('Responder a uma pergunta secreta', 1), ('Token por email', 0), ('Impressão digital', 1), ('Chave', 0),
              ('Escaneamento de retina', 1), ('Cartão inteligente', 0)],
      'q140': [('Um endereço IP pode ser usado para rastrear o comportamento online.', 0),
               ('Um endereço IP identifica exclusivamente um dispositivo na rede ou na Internet.', 0),
               ('Os endereços IP são usados apenas internamente e não devem ser expostos fora da sua rede.', 1),
               ('Os endereços IPv4 estão desatualizados e não têm mais suporte.', 1),
               ('Os endereços IPv6 são mais longos, mas ainda suscetíveis a ataques.', 0)],
      'q86': [('Serviços de diretório', 1), ('Email', 0), ('Impressão', 1), ('Web', 0)],
      'q34': [('Driverquery', 0), ('Msinfo32', 0), ('SFC', 1), ('Sigverif', 0), ('Gerenciador de Tarefas', 1)],
      'q24': [('Limpar arquivos de log', 0), ('Dados de comprometimento', 0), ('Elevar permissões de rede', 1),
              ('Monitorar portas de rede', 1)]}

# Relacionar colunas: (item da esquerda [texto exato do enunciado], trecho que identifica a opcao correta)
MATCH = {
    'q71': [('Ameaça', 'Um ataque malicioso'), ('Vetor de ataque', 'Um caminho ou método'), ('Exploração', 'Um ataque projetado'), ('Vulnerabilidade', 'Um ponto fraco')],
    'q39': [('Reconhecimento facial', 'Algo que você seja'), ('Token por SMS', 'Algo que você tenha'), ('Número do PIN', 'Algo que você conheça')],
    'q27': [('Política de Uso Aceitável', 'Essa política define um conjunto'), ('Política de identificação e autenticação', 'Essa política especifica quais'), ('Política de acesso à rede', 'Essa política identifica recursos'), ('Política de manutenção de rede', 'atualização'), ('Política de acesso remoto', 'Essa política define as condições'), ('Política de senha', 'comprimento')],
    'q47': [('Vishing', 'Os atores da ameaça usam chamadas'), ('Phishing', 'enviam e-mails aleatoriamente'), ('Smishing', 'criam mensagens de texto'), ('Spear phishing', 'e-mails cuidadosamente')],
    'q103': [('Infiltrado comprometido', 'fornece suas credenciais'), ('Infiltrado mal-intencionado', 'rouba especificações'), ('Infiltrado negligente', 'leva para casa')],
    'q78': [('Adware', 'redireciona o navegador'), ('Cryptojacking', 'assumir os recursos'), ('Rootkit', 'coleção de ferramentas'), ('Ransomware', 'criptografar'), ('Spyware', 'coletar secretamente')],
    'q56': [('Falsificação de IP', 'alteram pacotes de IP'), ('Falsificação de ARP', 'mensagens ARP falsas'), ('Ping flood', 'sobrecarregar'), ('Previsão de sequência TCP', 'prever sequências'), ('Verificação de porta', 'identificar portas')],
    'q67': [('Firewall', 'Impedir tráfego'), ('NAC', 'Aplicar políticas'), ('VPN', 'Proteger os fluxos')],
    'q117': [('Os dispositivos são gerenciados remotamente pela equipe do CSIRT', 'Permite que a empresa'), ('Funções de navegador desnecessárias são desabilitadas', 'Minimiza ataques'), ('A criptografia de arquivo está habilitada e funcionando', 'Reduz o risco')],
    'q37': [('Um serviço falha ao ser carregado durante a inicialização.', 'Erro'), ('Um usuário tenta, sem sucesso, acessar uma unidade de rede.', 'Auditoria sem êxito'), ('Um driver de rede é carregado com êxito.', 'Informações'), ('Um usuário entra no sistema.', 'Auditoria com êxito'), ('Um dispositivo de armazenamento com pouco espaço livre.', 'Aviso')],
    'q46': [('Processo de auditoria', 'Um exame independente'), ('Avaliação de segurança', 'Processos e procedimentos'), ('Monitoramento do sistema', 'Conscientização'), ('Garantia de informação', 'Documentação')],
    'q28': [('Novas fechaduras biométricas são instaladas', 'Controle preventivo'), ('Um disco com falha é substituído e o backup é restaurado', 'Controle corretivo'), ('Câmeras de vigilância são instaladas no perímetro do prédio', 'Controle investigativo')],
    'q150': [('Interrupções na cadeia de fornecimento', 'Fontes alternativas'), ('Erros do funcionário', 'Procedimentos padrão'), ('Ataque cibernético', 'Firewalls'), ('Desastres naturais', 'Instalações fortalecidas')],
    'q79': [('SNMP', 'Um protocolo'), ('Captura de pacote', 'interceptam'), ('SOAR', 'Ferramentas de software que são usadas'), ('SIEM', 'usadas para coletar dados de segurança')],
    'q128': [('Nível 6 (informativo)', 'Operação normal'), ('Nível 4 (aviso)', 'Um erro poderá'), ('Nível 1 (alerta)', 'A condição deve'), ('Nível 5 (notificação)', 'Evento incomum')],
    'q188': [('SIEM', 'Analisa e agrega'), ('SOAR', 'Automatiza operações'), ('SCAP', 'Automatiza a avaliação')],
    'q49': [('Fase de Preparação', 'Estabelecer a equipe'), ('Fase de Detecção & Análise', 'Determinar se ocorreu'), ('Fase de Atividade Pós-Incidente', 'Realizar uma reunião'), ('Fase de Contenção, Erradicação e Recuperação', 'Validar o endereço')],
    'q102': [('Plano de Resposta a Incidente', 'Detalha a abordagem'), ('Política de Resposta a Incidentes', 'Detalha o propósito'), ('Procedimentos de Resposta a Incidente', 'Inclui SOPs')],
}

# Flashcards (questoes abertas, sem alternativas na apostila) -> verdadeiro/falso.
# Enunciado = pergunta original, sem alteracao. "Resposta proposta" = a resposta da apostila (verdadeiro)
# ou o termo contrastante que a propria resolucao cita (falso).
FLASH = {
    'revisao-1': ('confidencialidade e autorização.', True),
    'revisao-2': ('confidencialidade.', False),
    'revisao-3': ('combina conhecimento da senha e posse da chave.', True),
    'revisao-4': ('smishing.', False),
    'revisao-5': ('DDoS.', True),
    'revisao-6': ('o MAC do host 192.168.10.80.', False),
    'revisao-7': ('IDS.', False),
    'revisao-8': ('é permitido pela primeira regra.', True),
    'revisao-9': ('VPN.', False),
    'revisao-10': ('DNS.', True),
    'revisao-11': ('BitLocker, se o volume estiver protegido e a chave fora do alcance do invasor.', True),
    'revisao-12': ('Segurança, desde que a auditoria esteja habilitada.', True),
    'revisao-13': ('640.', True),
    'revisao-14': ('testar em ambiente representativo e grupo piloto, monitorar, preparar reversão e liberar em ondas conforme criticidade.', True),
    'revisao-15': ('isolar o host conforme o plano e escalar o incidente.', True),
    'revisao-16': ('nada falta: o maior CVSS (9,8) define a primeira correção.', False),
    'revisao-17': ('STIX fornece o mecanismo de intercâmbio e TAXII representa a informação.', False),
    'revisao-18': ('transferência parcial.', True),
    'revisao-19': ('RTO de 15 minutos e RPO de 2 horas.', False),
    'revisao-20': ('DRP.', False),
    'revisao-21': ('preservar e correlacionar os registros de autenticação, validar se o acesso é esperado e escalar segundo o procedimento.', True),
    'revisao-22': ('SOAR.', False),
    'revisao-23': ('preservar o original, gerar imagem forense sob procedimento definido, verificar hashes e documentar a cadeia de custódia.', True),
    'revisao-24': ('falso positivo, se a validação confirmar atividade benigna.', True),
    'revisao-25': ('contenção, erradicação e recuperação, começando por contenção.', True),
    'net-1': ('Não.', False),
    'net-2': ('Confidencialidade, integridade e disponibilidade.', True),
    'net-3': ('Acesso direto à infraestrutura.', True),
    'net-4': ('Texto, ASCII e binário.', False),
    'net-5': ('Confidencialidade.', True),
    'net-6': ('Fragilidade das práticas de segurança.', True),
    'net-7': ('Falso.', False),
    'net-8': ('Problema de controle de acesso.', True),
    'net-9': ('OpenID Connect.', False),
    'net-10': ('A ficha do paciente.', True),
    'net-11': ('A autenticação exigida para compartilhamento de arquivos e mídia.', True),
    'net-12': ('Verdadeiro.', True),
    'net-13': ('Há uma vulnerabilidade presente naquela porta.', False),
    'net-14': ('Sim.', True),
}

# Justificativas ajustadas manualmente (texto da propria apostila, so reorganizado/limpo)
POR_QUE = {
    'q8': ['FISMA é a Lei Federal de Modernização da Segurança da Informação. Ela determina que todas as agências federais e prestadores de serviços dos EUA desenvolvam um método de proteção de seus sistemas de informação.'],
    'q13': ['O malware APT pode ter modificado as entradas de registro do SO e as entradas de arquivo do aplicativo que o software antimalware não seria capaz de corrigir totalmente.'],
    'q94': ['Um banco de dados é usado para procurar padrões de malware.'],
    'q10': ['Nessus: pode verificar redes em busca de vários tipos de vulnerabilidade, incluindo infecções desconhecidas, pontos fracos nos serviços de banco de dados voltados para a Web, patches de software ausentes, portas de escuta desnecessárias e muito mais.',
            'Wireshark: é um analisador de protocolo.'],
    'q197': ['SSH: é um protocolo que fornece uma conexão criptografada para proteger dados em trânsito.',
             'HTTPS: adiciona uma camada de criptografia ao protocolo HTTP e, segundo a apostila, usa o protocolo SSL para proteger os dados em trânsito, tornando-os ilegíveis entre origem e destino.'],
    'q120': ['Jailbreaking: é uma tentativa de contornar as restrições da conta do usuário em um dispositivo iOS.',
             'Rooting: é uma tentativa de obter privilégios raiz em um dispositivo Android.'],
    'q19': ['CybOX: é um esquema padronizado que fornece suporte a funções de segurança cibernética.',
            'STIX: é um conjunto de especificações para a troca de informações sobre ameaças cibernéticas.',
            'TAXII: é a especificação para um protocolo projetado para fornecer suporte a STIX.'],
    'q30': ['SIEM: é uma ferramenta usada para coletar dados de segurança, detectar ameaças e investigar/analisar ameaças.',
            'Wireshark: é uma ferramenta usada para analisar o tráfego de rede.'],
    'q166': ['Captura de pacote: é usada para capturar pacotes de IP que percorrem uma rede.',
             'NetFlow: é um sistema que coleta informações sobre pacotes que circulam pela rede.'],
    'q22': ['Um IDS é apenas um dispositivo de monitoramento: lê o tráfego por meio de sensores e compara as assinaturas de tráfego com um banco de dados para determinar se há suspeita de que seja malicioso. Não toma nenhuma medida por conta própria.',
            'Um IPS também lê o tráfego e o compara com um banco de dados, mas tem a capacidade de bloquear ou rejeitar um pacote com base em um conjunto de regras.'],
    'q39': ['Token por SMS: é uma senha que é enviada para você.', 'Número do PIN: é algo que você memorizou.', 'Reconhecimento facial: é algo exclusivamente seu.'],
    'q28': ['Controle corretivo: corrige uma falha que ocorreu.', 'Controle preventivo: impede que pessoas não autorizadas acessem a instalação.', 'Controle investigativo: detecta ameaças à segurança.'],
    'q75': ['O malware, também conhecido como software malicioso, compreende o código de computador que é usado para executar ações maliciosas em computadores-alvo por atores da ameaça. Esses códigos maliciosos se enquadram em três categorias gerais definidas por suas ações: cavalos de troia, worms e vírus.'],
    'q152': [], 'q163': [], 'q26': [], 'q33': [],
    'q128': ['Níveis do syslog: 0 Emergência (o sistema não pode ser usado); 1 Alerta (deve ser corrigido imediatamente); 2 Crítico; 3 Erro; 4 Aviso (pode indicar que um erro ocorrerá se a ação não for tomada); 5 Notificação (eventos incomuns, mas que não são condições de erro); 6 Informativo (eventos operacionais normais que não requerem ação); 7 Depuração (informações úteis aos desenvolvedores).'],
}
AVISO = {
    'q10': 'A apostila descreve o Wireshark apenas como analisador de protocolo e não explica por que ele conta como ferramenta de avaliação de vulnerabilidade.',
    'q82': 'A resposta "Reconhecimento passivo" não consta entre as opções do enunciado original; ela foi incluída como alternativa a partir da resolução da apostila.',
    'q33': 'A resolução da apostila repete as frases completas e traz, para a nuvem híbrida, uma descrição que não explica a escolha; por isso não há justificativa adicional.',
}


# ----------------------------------------------------------------- montagem das questoes
def pedaco(prompt, ini):
    return prompt.split(ini, 1)


def montar(b):
    q = dict(id=b['id'], titulo=b['titulo'], fonte=b['fonte'], tema=tema_de[b['id']])
    resp_ap, razoes, nota = explicacao(b['sol'])
    prompt = b['enunciado']
    q['nota'] = nota
    aviso = AVISO.get(b['id'])
    qid = b['id']

    if qid in FLASH:                                     # flashcard -> verdadeiro/falso
        proposta, verdade = FLASH[qid]
        texto = razoes[0] if resp_ap is None else None
        if resp_ap is None:                              # revisao-*: 1a frase = resposta
            partes = re.split(r'(?<=\.)\s+(?=[A-ZÀ-Ú])', texto, maxsplit=1)
            oficial = partes[0].strip()
            resto = partes[1].strip() if len(partes) > 1 else ''
            resto = limpar_trecho(resto)
        else:                                            # net-*: rotulo = resposta
            oficial = resp_ap
            resto = limpar_trecho(razoes[0]) if razoes else ''
        oficial = oficial.strip().rstrip('.')
        if verdade:
            assert norm(proposta) == norm(oficial), (qid, proposta, oficial)
        q.update(tipo='tf', enunciado=prompt, alts=['Verdadeiro', 'Falso'], correta=[0 if verdade else 1],
                 proposta=cap(proposta), oficial=cap(oficial), conv=True)
        q['porque'] = [cap(x) for x in dividir_sentencas(resto)]
        q['aviso'] = aviso
        return q

    if qid in MATCH:
        head, rest = prompt.split('\n' + 'Itens e opções da questão ', 1)
        spec = MATCH[qid]
        pos, L, R, starts = 0, [], [], []
        for l, _ in spec:
            k = rest.index(l, pos); starts.append((k, l)); pos = k + len(l)
        assert starts[0][0] == 0
        for i, (k, l) in enumerate(starts):
            fim = starts[i + 1][0] if i + 1 < len(starts) else len(rest)
            L.append(l); R.append(rest[k + len(l):fim].strip())
        assert ' '.join(f'{a} {c}' for a, c in zip(L, R)) == rest.strip(), qid
        corr = []
        for _, chave in spec:
            hit = [j for j, r in enumerate(R) if chave in r]
            assert len(hit) == 1, (qid, chave, hit); corr.append(hit[0])
        assert sorted(corr) == list(range(len(R))), (qid, corr)
        q.update(tipo='relacionar', cabecalho=head, esq=L, dir=R, correta=corr)
        if qid in POR_QUE:
            q['porque'] = POR_QUE[qid]
        else:
            q['porque'] = processar([sem_pares(limpar_trecho(' '.join(razoes)))])
        q['aviso'] = aviso
        return q

    if qid in YN:
        head, rest = prompt.split(' Sim Não ', 1)
        it = YN[qid]
        assert ' '.join(t for t, _ in it) == rest, qid
        q.update(tipo='simnao', cabecalho=head, itens=[t for t, _ in it], correta=[c for _, c in it])
        def etiqueta(rot):
            for t, c in it:
                if norm(rot) == norm(t) or norm(rot).startswith(norm(t) + ' '):
                    return f'{rot} ({"Sim" if c == 0 else "Não"})'
            return rot
        q['porque'] = processar(razoes, rot_fn=etiqueta)
        q['aviso'] = aviso
        return q

    if qid in FILL:
        linha, opts, corr = FILL[qid]
        head, rest = prompt.split('. ', 1); head += '.'
        assert rest.startswith(linha + ' '), qid
        partes = re.split(r'_{3,}', rest[len(linha) + 1:])
        assert len(partes) - 1 == len(opts) == len(corr), qid
        q.update(tipo='lacunas', cabecalho=head, partes=partes, opcoes=opts, correta=corr)
        q['porque'] = POR_QUE.get(qid, [])
        q['aviso'] = aviso
        return q

    # ----- escolha (inclui completar uma lacuna)
    alts = b['alts']
    correta = None
    if qid in SINGLE:
        opts, c = SINGLE[qid]
        head, rest = prompt.split('. ', 1); head += '.'
        assert rest.startswith(' / '.join(opts) + ' '), qid
        prompt = head + '\n' + rest[len(' / '.join(opts)) + 1:]
        alts, correta = opts, [c]
        if qid == 'q82':   # a resposta da apostila nao esta entre as opcoes: entra como alternativa
            alts, correta = [opts[0], 'Reconhecimento passivo'] + opts[1:], [1]
    elif re.search(r'selecione Verdadeiro ou Falso', prompt) and re.match(r'(Verdadeiro|Falso)', resp_ap or ''):
        alts = ['Verdadeiro', 'Falso']; correta = [0 if resp_ap.startswith('Verdadeiro') else 1]
        q['tipo_tf'] = True
    if alts and correta is None:
        if qid in GAB_MANUAL:
            correta = GAB_MANUAL[qid]
        else:
            primeira = limpar_trecho(razoes[0])
            if resp_ap:
                primeira = resp_ap
            else:
                primeira = re.sub(r'^Resposta e justificativa\.\s*', '', primeira)
            na = [norm(a) for a in alts]
            m = [i for i, a in enumerate(na) if a and norm(primeira).startswith(a)]
            assert len(m) == 1, (qid, m)
            correta = m
    assert alts and correta is not None, qid
    mm = re.search(r'Escolha\s*(\d)', prompt)
    precisa = int(mm.group(1)) if mm else 1
    assert len(correta) == precisa, (qid, correta, precisa)
    q.update(tipo='tf' if q.pop('tipo_tf', False) else 'escolha', enunciado=prompt, alts=alts, correta=correta, precisa=precisa)
    if q['tipo'] == 'tf':
        q.pop('precisa')

    # justificativa
    if qid in POR_QUE:
        q['porque'] = POR_QUE[qid]
    else:
        ecos = [alts[i] for i in correta] if precisa == 1 else []
        if q['tipo'] == 'tf':
            ecos = ['Verdadeiro', 'Falso']
        if precisa > 1 and resp_ap and resp_ap.rstrip().endswith(':'):
            # multipla com 'Resposta esperada': o rotulo do 1o item ficou no fim da resposta
            fim = norm(resp_ap.rstrip(': '))
            for i in correta:
                if fim.endswith(norm(alts[i])):
                    razoes = [f'{alts[i]}: ' + razoes[0]] + razoes[1:]
                    break
        q['porque'] = processar(razoes, ecos)
    q['aviso'] = aviso
    if not q['porque'] and not q['aviso']:
        q['aviso'] = 'A apostila informa apenas a resposta, sem justificativa detalhada.'
    return q


def dividir_sentencas(t):
    t = t.strip()
    return [x for x in re.split(r'(?<=[.!?])\s+(?=[A-ZÀ-Ú])', t) if x] if t else []


questoes = []
for i, b in enumerate(base):
    q = montar(b)
    q['n'] = i + 1
    questoes.append(q)

# ----------------------------------------------------------------- temas e sets
usados = sorted({q['tema'] for q in questoes})
mapa_tema = {t: i for i, t in enumerate(usados)}
temas_saida = [{'nome': temas[t]['nome'], 'cap': temas[t]['cap']} for t in usados]
for q in questoes:
    q['tema'] = mapa_tema[q['tema']]

rng = random.Random(2025)
regulares = [q for q in questoes if not q.get('conv')]
convertidas = [q for q in questoes if q.get('conv')]
n_sets_cheios = (len(questoes)) // TAM_SET
assert len(regulares) + len(convertidas) == 239
# 5 sets cheios: distribui as regulares (ordenadas por tema) em rodizio, completando com V/F convertidas
regulares.sort(key=lambda q: (q['tema'], q['n']))
sets = [[] for _ in range(n_sets_cheios)]
for i, q in enumerate(regulares):
    sets[i % n_sets_cheios].append(q['id'])
faltam = [TAM_SET - len(s) for s in sets]
rng.shuffle(convertidas)
cursor = 0
for k, s in enumerate(sets):
    for _ in range(faltam[k]):
        s.append(convertidas[cursor]['id']); cursor += 1
excluidas = [q['id'] for q in convertidas[cursor:]]   # sobras (nao formam um set de 46): ficam fora do simulado
sets_final = []
for s_ in sets:
    rng.shuffle(s_); sets_final.append(s_)
todos = [i for s_ in sets_final for i in s_]
assert len(todos) == n_sets_cheios * TAM_SET and len(set(todos)) == len(todos)
questoes = [q for q in questoes if q['id'] in set(todos)]

dados = {'temas': temas_saida, 'capitulos': capitulos, 'tamSet': TAM_SET, 'sets': sets_final}
os.makedirs(os.path.dirname(SAIDA), exist_ok=True)
js = ('/* Gerado por tools/gerar_questoes.py a partir da apostila. Nao editar manualmente. */\n'
      'const QUESTOES = ' + json.dumps(questoes, ensure_ascii=False, indent=None).replace('</', '<\\/') + ';\n'
      'const ESTRUTURA = ' + json.dumps(dados, ensure_ascii=False) + ';\n')
open(SAIDA, 'w', encoding='utf-8').write(js)
if __name__ == '__main__':
    from collections import Counter
    print('questoes:', len(questoes), Counter(q['tipo'] for q in questoes))
    print('sets:', [len(x) for x in sets_final], '| temas:', len(temas_saida), '| fora do simulado:', excluidas)
