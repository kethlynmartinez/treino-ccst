/* ==========================================================================
   Treino para o exame CCST — lógica do site
   Depende de js/questoes.js (QUESTOES e ESTRUTURA, gerados a partir da apostila).
   Seções: dados · estado/persistência · utilitários · estatísticas · imagens ·
           renderização (topo, início, introdução, prova, resultados) · ações · inicialização
   ========================================================================== */
(function () {
  'use strict';

  /* ===================================================================== dados */
  const TEMAS = ESTRUTURA.temas;
  const CAPITULOS = ESTRUTURA.capitulos;
  const SETS = ESTRUTURA.sets;
  const TAM_SET = ESTRUTURA.tamSet;
  const POR_ID = {};
  QUESTOES.forEach(q => { POR_ID[q.id] = q; });

  const DURACAO_MS = 50 * 60 * 1000;
  const CHAVE = 'ccst-treino-v2';
  const CHAVE_TEMA = 'ccst-treino-tema';
  const LETRAS = 'ABCDEFGH';
  const OBJETOS = ['computador', 'lupa', 'modem', 'cadeado'];

  function hash(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; }
  const ASSINATURA = 'v2:' + QUESTOES.length + ':' + hash(JSON.stringify(SETS));

  /* ============================================================ estado/persistência */
  function novoSet() {
    return { status: 'nao-iniciada', respostas: {}, idx: 0, fim: null, resultado: null, tentativas: 0 };
  }
  function estadoInicial() {
    return { assinatura: ASSINATURA, tela: 'home', atual: 0, rev: { k: 0, idx: 0 }, sets: SETS.map(novoSet) };
  }
  function carregar() {
    try {
      const r = JSON.parse(localStorage.getItem(CHAVE));
      if (r && r.assinatura === ASSINATURA && Array.isArray(r.sets) && r.sets.length === SETS.length) {
        r.rev = r.rev || { k: 0, idx: 0 };
        return r;
      }
    } catch (e) { /* sem armazenamento: segue sem salvar */ }
    return estadoInicial();
  }
  function salvar() { try { localStorage.setItem(CHAVE, JSON.stringify(E)); } catch (e) { /* ignora */ } }

  let E = carregar();
  let gradeAberta = false;     // painel "Questões" (não persiste)
  let pendente = null;         // seleção em andamento nas questões de relacionar colunas

  // Coerência após recarregar a página
  (function corrigirTelaInicial() {
    const s = E.sets[E.atual];
    if (E.tela === 'revisao') E.tela = 'resultado';
    if (E.tela === 'prova' && (!s || s.status !== 'em-andamento')) E.tela = s && s.status === 'finalizada' ? 'resultado' : 'intro';
    if (E.tela === 'intro' && s && s.status === 'em-andamento') E.tela = 'prova';
    if (E.tela === 'intro' && s && s.status === 'finalizada') E.tela = 'resultado';
    if (E.tela === 'resultado' && (!s || s.status !== 'finalizada')) E.tela = 'home';
    if (E.tela === 'geral' && !E.sets.every(x => x.status === 'finalizada')) E.tela = 'home';
  })();

  /* ============================================================== utilitários */
  const $ = id => document.getElementById(id);
  function esc(t) {
    return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function fmtTempo(ms) {
    const s = Math.max(0, Math.ceil(ms / 1000));
    return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  }
  function pct(a, b) { return b ? (a / b) * 100 : 0; }
  function fmtPct(v) { return (Math.round(v * 10) / 10).toString().replace('.', ',') + '%'; }
  function temaAtual() { return document.documentElement.getAttribute('data-tema') === 'escuro' ? 'escuro' : 'claro'; }
  function aplicarTema(t) {
    document.documentElement.setAttribute('data-tema', t);
    try { localStorage.setItem(CHAVE_TEMA, t); } catch (e) { /* ignora */ }
  }
  function nomeEstado(st) {
    return { 'nao-iniciada': 'Não iniciada', 'em-andamento': 'Em andamento', 'finalizada': 'Finalizada', 'reiniciada': 'Reiniciada' }[st];
  }
  function confirmar({ titulo, texto, ok = 'Confirmar', cancelar = 'Cancelar' }) {
    const d = $('dlg');
    if (!d || typeof d.showModal !== 'function') return Promise.resolve(window.confirm(titulo + '\n\n' + texto));
    $('dlgTitulo').textContent = titulo;
    $('dlgTexto').textContent = texto;
    $('dlgSim').textContent = ok;
    $('dlgNao').textContent = cancelar;
    return new Promise(res => {
      const fim = v => { d.close(); $('dlgSim').onclick = $('dlgNao').onclick = null; d.onclose = null; res(v); };
      $('dlgSim').onclick = () => fim(true);
      $('dlgNao').onclick = () => fim(false);
      d.onclose = () => res(false);
      d.showModal();
    });
  }

  /* ============================================================== estatísticas */
  function resposta(set, q) { return set.respostas[q.id]; }

  /** 'c' = acertou · 'w' = errou · 'p' = parcialmente respondida · null = sem resposta */
  function statusQ(q, a) {
    if (!a) return null;
    const cmp = (v, alvo) => v.length === alvo.length && v.every((x, i) => x === alvo[i]);
    if (q.tipo === 'escolha' || q.tipo === 'tf') {
      const sel = a.sel || [];
      const need = q.precisa || 1;
      if (sel.length < need) return sel.length ? 'p' : null;
      return sel.length === q.correta.length && sel.every(i => q.correta.includes(i)) ? 'c' : 'w';
    }
    const v = q.tipo === 'relacionar' ? a.par : a.sel;
    if (!v) return null;
    const n = v.filter(x => x != null).length;
    if (n < q.correta.length) return n ? 'p' : null;
    return cmp(v, q.correta) ? 'c' : 'w';
  }

  function calcSet(k) {
    const set = E.sets[k];
    const r = { total: SETS[k].length, acertos: 0, erros: 0, brancas: 0, erradas: [], semResposta: [], porTema: {} };
    SETS[k].forEach(id => {
      const q = POR_ID[id];
      const s = statusQ(q, resposta(set, q));
      const t = r.porTema[q.tema] || (r.porTema[q.tema] = { tema: q.tema, total: 0, ok: 0, erro: 0, branco: 0 });
      t.total++;
      if (s === 'c') { r.acertos++; t.ok++; }
      else if (s === 'w') { r.erros++; t.erro++; r.erradas.push(id); }
      else { r.brancas++; t.branco++; r.semResposta.push(id); }
    });
    r.pct = pct(r.acertos, r.total);
    return r;
  }
  function calcGeral() {
    const g = { total: 0, acertos: 0, erros: 0, brancas: 0, porTema: {}, porSet: [] };
    SETS.forEach((_, k) => {
      const c = calcSet(k);
      g.porSet.push(c);
      g.total += c.total; g.acertos += c.acertos; g.erros += c.erros; g.brancas += c.brancas;
      Object.values(c.porTema).forEach(t => {
        const a = g.porTema[t.tema] || (g.porTema[t.tema] = { tema: t.tema, total: 0, ok: 0, erro: 0, branco: 0 });
        a.total += t.total; a.ok += t.ok; a.erro += t.erro; a.branco += t.branco;
      });
    });
    g.pct = pct(g.acertos, g.total);
    return g;
  }
  function listaTemas(porTema) {
    return Object.values(porTema).filter(t => t.total > 0).map(t => Object.assign({ pct: pct(t.ok, t.total) }, t));
  }
  function destaques(porTema) {
    const l = listaTemas(porTema);
    if (!l.length) return { melhor: null, pior: null };
    const melhor = l.reduce((a, b) => (b.pct > a.pct || (b.pct === a.pct && b.ok > a.ok) ? b : a));
    const pior = l.reduce((a, b) => (b.pct < a.pct || (b.pct === a.pct && b.erro > a.erro) ? b : a));
    return { melhor, pior, lista: l };
  }

  /* ================================================================== imagens */
  function img(nome, estilo, cls) {
    return `<img class="sprite ${cls || ''}" src="assets/${nome}.png" alt="" aria-hidden="true" decoding="async"${estilo ? ` style="${estilo}"` : ''}>`;
  }
  const ROT = [-8, 5, -4, 9, -11, 3];
  function objetoDecor(pos) {
    const nome = OBJETOS[pos % OBJETOS.length];
    const flip = pos % 3 === 1 ? ' scaleX(-1)' : '';
    return { esq: pos % 2 === 1, html: img(nome, `transform:rotate(${ROT[pos % ROT.length]}deg)${flip}`) };
  }
  /** grupo dos quatro objetos pixel art, com ângulos/orientações diferentes em cada composição */
  const COMPOSICOES = {
    inicio:  [['computador', -4, 0], ['lupa', 8, 1], ['modem', -6, 0], ['cadeado', 5, 1]],
    encerra: [['modem', 7, 1], ['cadeado', -5, 0], ['lupa', -10, 0], ['computador', 4, 1]]
  };
  function grupoObjetos(nome) {
    return COMPOSICOES[nome].map(([o, rot, flip]) => img(o, `transform:rotate(${rot}deg)${flip ? ' scaleX(-1)' : ''}`)).join('');
  }

  /* ============================================== componentes visuais (design system) */
  /** brilho de 4 pontas (decorativo). cor: limao | laranja | creme */
  function brilho(cor, cls) {
    return `<svg class="brilho brilho-${cor} ${cls || ''}" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 1C12.8 7.6 16.4 11.2 23 12C16.4 12.8 12.8 16.4 12 23C11.2 16.4 7.6 12.8 1 12C7.6 11.2 11.2 7.6 12 1Z"/></svg>`;
  }
  /** barra de título da janela retrô; é só decoração (o título real fica no conteúdo) */
  function barraJanela(titulo) {
    return `<div class="janela-barra" aria-hidden="true"><span class="janela-titulo">${esc(titulo)}</span>` +
      '<span class="janela-botoes"><span class="jb jb-min"></span><span class="jb jb-max"></span><span class="jb jb-fechar"></span></span></div>';
  }
  /** janela: componente-base de todos os blocos de conteúdo */
  function janela(titulo, corpo, opt) {
    const o = opt || {};
    const tag = o.tag || 'section';
    return `<${tag} class="janela ${o.cls || ''}"${o.attrs ? ' ' + o.attrs : ''}>${barraJanela(titulo)}<div class="janela-corpo">${corpo}</div></${tag}>`;
  }

  /* ====================================================================== topo */
  function renderTopo() {
    const k = E.atual, set = E.sets[k];
    const emProva = E.tela === 'prova' && set && set.status === 'em-andamento';
    const emRevisao = E.tela === 'revisao';
    let topo = `<div class="faixa" aria-hidden="true"></div>
      <div class="topo-in">
        <div class="marca"><span class="marca-icone">${img('cadeado')}</span><div><span class="marca-t">Treino CCST</span><span class="marca-b">Conteúdo baseado na apostila do Mulher Digital</span></div></div>
        <button class="btn mini icone" data-acao="tema" type="button" aria-label="Alternar entre tema claro e escuro">${temaAtual() === 'escuro' ? '☀ Tema claro' : '☾ Tema escuro'}</button>
      </div>`;
    let h = '';
    if (emProva) {
      const tot = SETS[k].length;
      const resp = SETS[k].filter(id => { const s = statusQ(POR_ID[id], resposta(set, POR_ID[id])); return s === 'c' || s === 'w'; }).length;
      h += `<div class="prova-barra"><div class="topo-in">
        <span class="pos">Set ${k + 1}/${SETS.length} <small>· Questão ${set.idx + 1}/${tot} · ${resp} respondida${resp === 1 ? '' : 's'}</small></span>
        <div class="progresso" role="progressbar" aria-label="Progresso do set" aria-valuemin="0" aria-valuemax="${tot}" aria-valuenow="${resp}"><div class="trilho"><i style="width:${pct(resp, tot)}%"></i></div></div>
        <span class="cron" id="cron" role="timer" aria-label="Tempo restante">50:00</span>
        <button class="btn mini" data-acao="grade" type="button" aria-expanded="${gradeAberta}">Questões</button>
        <button class="btn mini perigo" data-acao="reiniciar" type="button">Reiniciar</button>
        <button class="btn mini prim" data-acao="finalizar" type="button">Finalizar</button>
      </div></div>`;
    } else if (emRevisao) {
      const rv = E.rev;
      h += `<div class="prova-barra"><div class="topo-in">
        <span class="pos">Revisão do Set ${rv.k + 1} <small>· Questão ${rv.idx + 1}/${SETS[rv.k].length}</small></span>
        <span class="espaco"></span>
        <button class="btn mini" data-acao="grade" type="button" aria-expanded="${gradeAberta}">Questões</button>
        <button class="btn mini prim" data-acao="voltar-resultado" type="button">Voltar ao resultado</button>
      </div></div>`;
    }
    $('topo').innerHTML = topo;
    $('barraConteudo').innerHTML = h;
  }

  /* ========================================================= tela: início (home) */
  function renderHome() {
    const algum = E.sets.some(s => s.status !== 'nao-iniciada');
    const todos = E.sets.every(s => s.status === 'finalizada');
    const ultimo = SETS[SETS.length - 1].length;
    let h = `<section class="hero" aria-labelledby="heroTitulo">
      <div class="hero-cab">
        <span class="chip chip-limao">Mulher Digital</span>
        <h1 id="heroTitulo">Treino para o exame <mark>CCST</mark></h1>
        <ul class="fatos">
          <li class="chip">Apostila do Mulher Digital · CCST Cybersecurity 100-160</li>
          <li class="chip">${TAM_SET} questões por set</li>
          <li class="chip">50 minutos por set</li>
          <li class="chip">${SETS.length} sets${ultimo < TAM_SET ? ` (o último tem ${ultimo} questões)` : ''}</li>
        </ul>
        <div class="acoes">
          ${!algum
            ? '<button class="btn prim grande" data-acao="iniciar-home" type="button">Iniciar simulado</button>'
            : todos
              ? '<button class="btn prim grande" data-acao="geral" type="button">Ver relatório geral</button>'
              : '<button class="btn prim grande" data-acao="continuar" type="button">Continuar simulado</button>'}
        </div>
      </div>
      ${janela('bem-vinda.txt', `
        <p class="destaque-txt">Bem-vinda ao seu ambiente de preparação para o exame CCST!</p>
        <p>Este site reúne questões baseadas na apostila de estudos do Mulher Digital. A proposta é ajudar você a testar seus conhecimentos, revisar os conteúdos e acompanhar seu desempenho ao longo dos simulados.</p>
        <p>Responda às questões, leia os feedbacks e identifique os assuntos que precisam de mais atenção.</p>
        <p>Prepare-se, respeite seu ritmo e boa sorte!</p>`, { cls: 'hero-texto', tag: 'div' })}
      <div class="objetos-hero" role="img" aria-label="Computador, lupa, modem e cadeado em pixel art">${grupoObjetos('inicio')}
        ${brilho('limao', 'b1')}${brilho('laranja', 'b2')}${brilho('creme', 'b3')}${brilho('limao', 'b4')}</div>
    </section>`;
    if (algum) {
      h += janela('progresso.log', `<h2>Seu progresso</h2>
        <ul class="lista-sets">${E.sets.map((s, k) => {
          const c = s.status === 'finalizada' ? calcSet(k) : null;
          return `<li><span class="nome">Set ${k + 1} · ${SETS[k].length} questões</span>
            <span class="chip estado ${s.status}">${nomeEstado(s.status)}</span>
            ${c ? `<span>${c.acertos} acertos · ${fmtPct(c.pct)}</span><button class="btn mini" data-acao="ver-resultado" data-i="${k}" type="button">Ver resultado</button>` : ''}
          </li>`;
        }).join('')}</ul>
        <div class="acoes"><button class="btn mini perigo" data-acao="apagar" type="button">Apagar todo o histórico e começar novamente</button></div>`, { cls: 'progresso-geral' });
    }
    $('principal').innerHTML = h;
  }

  /* ================================================ tela: introdução (antes do set) */
  function renderIntro() {
    const k = E.atual, set = E.sets[k];
    $('principal').innerHTML = janela(`set_${String(k + 1).padStart(2, '0')}.exe`, `
      <span class="chip chip-laranja">${set.status === 'reiniciada' ? 'Set reiniciado' : 'Próximo set'}</span>
      <h2>Set ${k + 1} de ${SETS.length}</h2>
      <p>${SETS[k].length} questões · 50 minutos${SETS[k].length < TAM_SET ? ' (set final, com menos questões)' : ''}.<br>O cronômetro só começa quando você clicar em <b>Iniciar</b>.</p>
      <div class="objetos">${brilho('limao', 'b1')}${img(OBJETOS[k % 4], 'transform:rotate(-6deg)')}${img(OBJETOS[(k + 1) % 4], 'transform:rotate(7deg) scaleX(-1)')}${img(OBJETOS[(k + 2) % 4], 'transform:rotate(-3deg)')}${brilho('laranja', 'b2')}</div>
      <div class="acoes acoes-centro"><button class="btn prim grande" data-acao="iniciar-set" type="button">Iniciar</button></div>
      <p class="intro-voltar"><button class="link" data-acao="home" type="button">Voltar ao início</button></p>`, { cls: 'intro-set' });
  }

  /* ======================================================= tela: prova / revisão */
  function ctx() {
    if (E.tela === 'revisao') return { k: E.rev.k, idx: E.rev.idx, travado: true };
    const s = E.sets[E.atual];
    return { k: E.atual, idx: s.idx, travado: s.status !== 'em-andamento' };
  }

  function renderQuestao(jaResp) {
    const { k, idx, travado } = ctx();
    const set = E.sets[k], q = POR_ID[SETS[k][idx]];
    const a = set.respostas[q.id] || {};
    const dec = objetoDecor(idx);
    let h = '';
    if (E.tela === 'revisao') h += '<p class="trava-info">Modo de revisão: as respostas deste set estão bloqueadas.</p>';
    h += renderGrade(k, idx, travado);
    const ultima = idx === SETS[k].length - 1;
    h += janela(`set_${String(k + 1).padStart(2, '0')} · questão ${idx + 1} de ${SETS[k].length}`, `
      <div class="q-cab ${dec.esq ? 'esq' : ''}">
        <div class="txt"><h2 id="qtitulo">${esc(q.titulo)}</h2><p class="fonte">${esc(q.fonte)}</p>
        ${q.conv ? '<span class="chip tag-conv">Formato verdadeiro/falso</span>' : ''}</div>${dec.html}
      </div>` + corpoQuestao(q, a, travado) +
      `<div class="nav"><button class="btn" data-acao="ant" type="button" ${idx === 0 ? 'disabled' : ''}>← Questão anterior</button>
      <button class="btn prim" data-acao="prox" type="button" ${ultima ? 'disabled' : ''}>Próxima questão →</button></div>`,
      { tag: 'article', cls: 'questao', attrs: 'aria-labelledby="qtitulo"' });
    $('principal').innerHTML = h;
    if (jaResp) {
      const fb = $('principal').querySelector('.fb');
      if (fb) fb.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }

  function renderGrade(k, idx, travado) {
    const set = E.sets[k];
    return janela('questoes.dir', `
      <p class="legenda">Verde com ✓ = acertou · Laranja com ✗ = errou · Tracejado = resposta incompleta · Sem cor = não respondida${travado ? '' : ' (o resultado de cada questão aparece assim que você responde)'}</p>
      <div class="celulas">${SETS[k].map((id, i) => {
        const s = statusQ(POR_ID[id], resposta(set, POR_ID[id]));
        return `<button class="gc ${s || ''} ${i === idx ? 'cur' : ''}" data-acao="ir" data-i="${i}" type="button" aria-label="Questão ${i + 1}${s === 'c' ? ', acertou' : s === 'w' ? ', errou' : s === 'p' ? ', incompleta' : ', sem resposta'}"${i === idx ? ' aria-current="true"' : ''}>${i + 1}</button>`;
      }).join('')}</div>`, { cls: `grade ${gradeAberta ? 'on' : ''}`, attrs: 'aria-label="Navegação entre questões"' });
  }

  function corpoQuestao(q, a, travado) {
    const st = statusQ(q, a);
    const feito = st === 'c' || st === 'w';
    const mostrar = feito || travado;
    const dis = travado ? 'disabled' : '';
    let h = '';

    if (q.tipo === 'escolha') {
      h += `<p class="enunciado">${esc(q.enunciado)}</p>`;
      if (q.precisa > 1) h += `<p class="dica">Selecione ${q.precisa} alternativas. O resultado aparece ao marcar a ${q.precisa}ª.</p>`;
      const sel = a.sel || [];
      h += '<ul class="alts">' + q.alts.map((t, i) => {
        const s = sel.includes(i);
        let c = 'alt' + (s ? ' sel' : ''), marca = '';
        if (mostrar) {
          if (q.correta.includes(i)) { c += ' certa'; marca = s ? '✓ correta · sua resposta' : '✓ correta'; }
          else if (s) { c += ' errada'; marca = '✗ sua resposta'; }
        }
        return `<li><button class="${c}" data-acao="r-esc" data-i="${i}" type="button" aria-pressed="${s}" ${dis}><span class="l">${LETRAS[i]}</span><span class="t">${esc(t)}</span><span class="marca-r">${marca}</span></button></li>`;
      }).join('') + '</ul>';
    }

    else if (q.tipo === 'tf') {
      if (q.conv) {
        h += `<p class="enunciado">${esc(q.enunciado)}</p>
          <div class="proposta"><b>Resposta proposta:</b> ${esc(q.proposta)}</div>
          <p class="dica">Esta resposta proposta está correta? Marque Verdadeiro ou Falso.</p>`;
      } else {
        h += `<p class="enunciado">${esc(q.enunciado)}</p>`;
      }
      const sel = a.sel || [];
      h += '<div class="vf">' + q.alts.map((t, i) => {
        const s = sel.includes(i);
        let c = 'alt' + (s ? ' sel' : ''), marca = '';
        if (mostrar) {
          if (q.correta.includes(i)) { c += ' certa'; marca = s ? '✓ correta · sua resposta' : '✓ correta'; }
          else if (s) { c += ' errada'; marca = '✗ sua resposta'; }
        }
        return `<button class="${c}" data-acao="r-esc" data-i="${i}" type="button" aria-pressed="${s}" ${dis}><span class="l">${i ? 'F' : 'V'}</span><span class="t">${esc(t)}</span><span class="marca-r">${marca}</span></button>`;
      }).join('') + '</div>';
    }

    else if (q.tipo === 'relacionar') {
      const par = a.par || Array(q.esq.length).fill(null);
      const dono = j => par.indexOf(j);
      h += `<p class="enunciado">${esc(q.cabecalho)}</p>
        <p class="dica">Clique em um item da esquerda e depois na opção correspondente da direita para conectá-los. Clique novamente para trocar. O resultado aparece ao conectar todos.</p>
        <div class="colunas"><h3>Itens</h3><h3>Opções</h3>`;
      const NCOR = 6;  // selos .cor-0 a .cor-5 (tokens em css/estilo.css)
      for (let i = 0; i < q.esq.length; i++) {
        let c = 'cel' + (pendente && pendente.lado === 'E' && pendente.i === i ? ' ativa' : '');
        if (mostrar && par[i] != null) c += par[i] === q.correta[i] ? ' certa' : ' errada';
        else if (mostrar) c += ' errada';
        const corrige = mostrar && par[i] !== q.correta[i] ? `<span class="corrige">✓ correta: ${esc(q.dir[q.correta[i]])}</span>` : '';
        h += `<button class="${c}" data-acao="rel-e" data-i="${i}" type="button" ${dis}><span class="selo on cor-${i % NCOR}">${LETRAS[i]}</span><span>${esc(q.esq[i])}${corrige}</span></button>`;
        const d = dono(i);
        let c2 = 'cel' + (pendente && pendente.lado === 'D' && pendente.i === i ? ' ativa' : '');
        if (mostrar && d >= 0) c2 += q.correta[d] === i ? ' certa' : ' errada';
        h += `<button class="${c2}" data-acao="rel-d" data-i="${i}" type="button" ${dis}><span class="selo ${d >= 0 ? 'on cor-' + (d % NCOR) : ''}">${d >= 0 ? LETRAS[d] : ''}</span><span>${esc(q.dir[i])}</span></button>`;
      }
      h += '</div>';
    }

    else if (q.tipo === 'lacunas') {
      const sel = a.sel || Array(q.correta.length).fill(null);
      h += `<p class="enunciado">${esc(q.cabecalho)}</p><p class="lacuna-txt">`;
      q.partes.forEach((p, k) => {
        h += esc(p);
        if (k < q.correta.length) {
          const cl = mostrar && sel[k] != null ? (sel[k] === q.correta[k] ? 'certa' : 'errada') : '';
          h += `<span class="lac-n ${cl}" aria-label="Lacuna ${k + 1}">${k + 1}</span>`;
        }
      });
      h += '</p><p class="dica">Escolha a opção de cada lacuna. O resultado aparece ao preencher todas.</p>';
      q.opcoes.forEach((ops, k) => {
        h += `<div class="lac-grupo"><h3>Lacuna ${k + 1}</h3><div class="lac-opcoes">` + ops.map((o, j) => {
          const s = sel[k] === j;
          let c = 'alt' + (s ? ' sel' : '');
          if (mostrar) { if (q.correta[k] === j) c += ' certa'; else if (s) c += ' errada'; }
          return `<button class="${c}" data-acao="lac" data-b="${k}" data-i="${j}" type="button" aria-pressed="${s}" ${dis}><span class="t">${esc(o)}</span></button>`;
        }).join('') + '</div></div>';
      });
    }

    else if (q.tipo === 'simnao') {
      const sel = a.sel || Array(q.itens.length).fill(null);
      h += `<p class="enunciado">${esc(q.cabecalho)}</p>
        <p class="dica">Marque Sim ou Não em cada linha. O resultado aparece ao responder todas.</p><div class="sn">`;
      q.itens.forEach((t, r) => {
        let rc = '';
        if (mostrar && sel[r] != null) rc = sel[r] === q.correta[r] ? 'certa' : 'errada';
        else if (mostrar) rc = 'errada';
        const b = (v, rot) => {
          let c = 'alt' + (sel[r] === v ? ' sel' : '');
          if (mostrar) { if (q.correta[r] === v) c += ' certa'; else if (sel[r] === v) c += ' errada'; }
          return `<button class="${c}" data-acao="yn" data-r="${r}" data-v="${v}" type="button" aria-pressed="${sel[r] === v}" ${dis}>${rot}</button>`;
        };
        h += `<div class="sn-linha ${rc}"><span class="t">${esc(t)}</span><span class="bts">${b(0, 'Sim')}${b(1, 'Não')}</span>${mostrar && sel[r] !== q.correta[r] ? `<span class="corrige">✓ correta: ${q.correta[r] ? 'Não' : 'Sim'}</span>` : ''}</div>`;
      });
      h += '</div>';
    }

    if (mostrar) h += feedback(q, st);
    return h;
  }

  function feedback(q, st) {
    const ok = st === 'c';
    const cab = st === 'c' ? '✓ Você acertou!' : st === 'w' ? '✗ Você errou.' : 'Questão sem resposta';
    const cls = st === 'c' ? 'ok' : st === 'w' ? 'bad' : 'neutro';
    let corr = '';
    if (q.tipo === 'escolha') {
      corr = `<h4>${q.correta.length > 1 ? 'Alternativas corretas' : 'Alternativa correta'}</h4>` +
        q.correta.map(i => `<p class="resp">${LETRAS[i]}) ${esc(q.alts[i])}</p>`).join('');
    } else if (q.tipo === 'tf') {
      const v = q.alts[q.correta[0]];
      corr = `<h4>Resposta correta</h4><p class="resp">${v}</p>`;
      if (q.conv) corr += `<p>${q.correta[0] === 0 ? 'A resposta proposta é a resposta da apostila.' : `A resposta da apostila é: <b>${esc(q.oficial)}</b>.`}</p>`;
    } else if (q.tipo === 'relacionar') {
      corr = '<h4>Associações corretas</h4>' + q.esq.map((l, i) => `<p class="resp">${LETRAS[i]}) ${esc(l)} → ${esc(q.dir[q.correta[i]])}</p>`).join('');
    } else if (q.tipo === 'lacunas') {
      corr = '<h4>Respostas corretas</h4>' + q.correta.map((c, k) => `<p class="resp">Lacuna ${k + 1}: ${esc(q.opcoes[k][c])}</p>`).join('');
    }
    let pq = '';
    if (q.porque && q.porque.length) pq = '<h4>Por quê (conforme a apostila)</h4>' + q.porque.map(p => `<p>${esc(p)}</p>`).join('');
    const av = q.aviso ? `<h4>Atenção</h4><p class="aviso">${esc(q.aviso)}</p>` : '';
    const nt = q.nota ? `<h4>Nota de revisão da apostila</h4><p class="nota">${esc(q.nota)}</p>` : '';
    return `<div class="fb ${cls}" role="status" aria-live="polite"><div class="fb-cab">${cab}</div><div class="fb-corpo">${corr}${pq}${av}${nt}</div></div>`;
  }

  /* ======================================================== tela: resultado do set */
  function linhasTemas(porTema) {
    let h = '';
    CAPITULOS.forEach((cap, c) => {
      const itens = listaTemas(porTema).filter(t => TEMAS[t.tema].cap === c);
      if (!itens.length) return;
      const ok = itens.reduce((s, t) => s + t.ok, 0), tot = itens.reduce((s, t) => s + t.total, 0);
      h += `<h4 class="cap-tit">${esc(cap)} <span class="muted">· ${ok}/${tot} (${fmtPct(pct(ok, tot))})</span></h4>`;
      itens.forEach(t => {
        h += `<div class="tema-linha"><span class="nome">${esc(TEMAS[t.tema].nome)}</span>
          <span class="barra" aria-hidden="true"><i style="width:${t.pct}%"></i></span>
          <span class="num"><b>${t.ok}/${t.total}</b> · ${fmtPct(t.pct)}<br><small class="muted">${t.erro} erro${t.erro === 1 ? '' : 's'} · ${t.branco} sem resposta</small></span></div>`;
      });
    });
    return h;
  }
  function blocoDestaques(porTema) {
    const d = destaques(porTema);
    if (!d.melhor) return '';
    const piorSemErro = d.pior.pct === 100;
    return `<div class="destaques">
      <div class="destaque melhor"><b>Tema com maior aproveitamento</b>${esc(TEMAS[d.melhor.tema].nome)}<br><small>${d.melhor.ok}/${d.melhor.total} · ${fmtPct(d.melhor.pct)}</small></div>
      <div class="destaque pior"><b>Tema com maior dificuldade</b>${piorSemErro ? 'Nenhum: todos os temas tiveram 100% de acertos.' : `${esc(TEMAS[d.pior.tema].nome)}<br><small>${d.pior.ok}/${d.pior.total} · ${fmtPct(d.pior.pct)}</small>`}</div>
    </div>`;
  }

  function renderResultado() {
    const k = E.atual, set = E.sets[k], c = calcSet(k);
    const prox = k + 1 < SETS.length;
    const todos = E.sets.every(s => s.status === 'finalizada');
    const msg = c.pct >= 70 ? 'Bom desempenho! Revise os temas indicados abaixo e siga em frente.'
      : c.pct >= 50 ? 'Você está no caminho. Reveja os temas com menor aproveitamento.'
      : 'Continue estudando: leia os feedbacks das questões erradas e revise os temas indicados.';
    const usado = set.resultado && set.resultado.tempoMs != null ? set.resultado.tempoMs : null;
    const li = id => {
      const q = POR_ID[id], i = SETS[k].indexOf(id);
      return `<li><span class="t"><b>${esc(q.titulo)}</b> (Set ${k + 1}, nº ${i + 1}) — ${esc(resumo(q))}</span><button class="btn mini" data-acao="revisar" data-i="${i}" type="button">Revisar</button></li>`;
    };
    $('principal').innerHTML = janela(`resultado_set_${String(k + 1).padStart(2, '0')}.log`, `
      <div class="res-topo"><div class="res-sprite">${img(OBJETOS[k % 4], `transform:rotate(${k % 2 ? 8 : -8}deg)${k % 2 ? ' scaleX(-1)' : ''}`)}${brilho('limao', 'b1')}${brilho('laranja', 'b2')}</div>
        <div><span class="chip chip-limao">Set ${k + 1} finalizado</span><h2>Resultado do Set ${k + 1}</h2><p class="balao">${msg}</p>
        ${usado != null ? `<p class="muted">Tempo usado: ${fmtTempo(usado)} de 50:00</p>` : ''}</div></div>
      <div class="stats">
        <div class="stat ok"><b>${c.acertos}</b>Acertos</div>
        <div class="stat bad"><b>${c.erros}</b>Erros</div>
        <div class="stat"><b>${c.brancas}</b>Sem resposta</div>
        <div class="stat"><b>${fmtPct(c.pct)}</b>Aproveitamento</div>
      </div>
      ${blocoDestaques(c.porTema)}
      <h3>Desempenho por tema</h3>${linhasTemas(c.porTema)}
      <h3 class="sec-tit">Questões erradas (${c.erros})</h3>
      ${c.erradas.length ? `<ul class="lista-erros">${c.erradas.map(li).join('')}</ul>` : '<p>Nenhuma questão errada neste set.</p>'}
      ${c.semResposta.length ? `<h3 class="sec-tit">Questões sem resposta (${c.semResposta.length})</h3><ul class="lista-erros">${c.semResposta.map(li).join('')}</ul>` : ''}
      <div class="acoes">
        <button class="btn" data-acao="revisar" data-i="0" type="button">Revisar todas as questões</button>
        ${todos ? '<button class="btn prim" data-acao="geral" type="button">Ver relatório geral</button>'
          : prox ? `<button class="btn prim" data-acao="proximo-set" type="button">Ir para o Set ${k + 2} →</button>` : ''}
        <button class="btn" data-acao="home" type="button">Voltar ao início</button>
      </div>`, { cls: 'res' });
  }
  function resumo(q) {
    const t = (q.tipo === 'relacionar' || q.tipo === 'lacunas' || q.tipo === 'simnao') ? q.cabecalho : q.enunciado;
    const s = t.replace(/\s+/g, ' ');
    return s.length > 110 ? s.slice(0, 110) + '…' : s;
  }

  /* ========================================================= tela: relatório geral */
  function renderGeral() {
    const g = calcGeral();
    const d = destaques(g.porTema);
    const melhores = (d.lista || []).slice().sort((a, b) => b.pct - a.pct || b.ok - a.ok).slice(0, 3);
    const piores = (d.lista || []).filter(t => t.pct < 100).sort((a, b) => a.pct - b.pct || b.erro - a.erro).slice(0, 3);
    const item = t => `<li><b>${esc(TEMAS[t.tema].nome)}</b> — ${t.ok}/${t.total} (${fmtPct(t.pct)})</li>`;
    $('principal').innerHTML = janela('parabens.exe', `
        <div class="fim-grupo" role="img" aria-label="Modem, cadeado, lupa e computador em pixel art">${brilho('limao', 'b1')}${grupoObjetos('encerra')}${brilho('laranja', 'b2')}</div>
        <h2>Você chegou até aqui! Continue revisando, respeite seu ritmo e confie no que aprendeu. Boa sorte na sua prova!</h2>`, { cls: 'fim-msg' }) +
      janela('relatorio_geral.log', `
        <h2>Relatório geral</h2>
        <div class="stats">
          <div class="stat"><b>${g.acertos + g.erros}</b>Questões respondidas</div>
          <div class="stat ok"><b>${g.acertos}</b>Acertos</div>
          <div class="stat bad"><b>${g.erros}</b>Erros</div>
          <div class="stat"><b>${g.brancas}</b>Sem resposta</div>
          <div class="stat"><b>${fmtPct(g.pct)}</b>Aproveitamento geral<br><small>(acertos ÷ ${g.total} questões)</small></div>
        </div>
        <h3>Resultado por set</h3>
        <ul class="lista-sets">${g.porSet.map((c, k) => `<li><span class="nome">Set ${k + 1}</span><span>${c.acertos} acertos · ${c.erros} erros · ${c.brancas} sem resposta · <b>${fmtPct(c.pct)}</b></span><button class="btn mini" data-acao="ver-resultado" data-i="${k}" type="button">Ver resultado</button></li>`).join('')}</ul>
        <div class="destaques">
          <div class="destaque melhor"><b>Temas com melhor desempenho</b><ol>${melhores.map(item).join('')}</ol></div>
          <div class="destaque pior"><b>Temas que precisam de mais estudo</b>${piores.length ? `<ol>${piores.map(item).join('')}</ol>` : '<p>Nenhum: todos os temas tiveram 100% de acertos.</p>'}</div>
        </div>
        <h3>Desempenho por tema</h3>${linhasTemas(g.porTema)}
        <div class="acoes">
          <button class="btn" data-acao="home" type="button">Voltar ao início</button>
          <button class="btn perigo" data-acao="apagar" type="button">Apagar todo o histórico e começar novamente</button>
        </div>`);
  }

  /* ============================================================ renderização geral */
  function renderMain(jaResp) {
    const foco = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.acao
      ? Object.assign({}, document.activeElement.dataset) : null;
    switch (E.tela) {
      case 'intro': renderIntro(); break;
      case 'prova':
      case 'revisao': renderQuestao(jaResp); break;
      case 'resultado': renderResultado(); break;
      case 'geral': renderGeral(); break;
      default: renderHome();
    }
    if (foco) {
      const sel = Object.keys(foco).map(k => `[data-${k.replace(/[A-Z]/g, m => '-' + m.toLowerCase())}="${foco[k]}"]`).join('');
      const el = $('principal').querySelector(sel);
      if (el && !el.disabled) el.focus({ preventScroll: true });
    }
  }
  function render(jaResp) { renderTopo(); renderMain(jaResp); tick(); }
  function topoRolagem() { window.scrollTo(0, 0); }

  /* ================================================================= cronômetro */
  function tick() {
    const el = $('cron'), av = $('avisoTempo');
    const s = E.sets[E.atual];
    if (!el || !s || s.status !== 'em-andamento' || E.tela !== 'prova') { av.classList.remove('on'); return; }
    const resta = s.fim - Date.now();
    el.textContent = fmtTempo(resta);
    el.classList.toggle('baixo', resta > 0 && resta <= 5 * 60000);
    el.classList.toggle('fim', resta <= 0);
    av.classList.toggle('on', resta <= 0);
  }

  /* ===================================================================== ações */
  function iniciarSet(k) {
    const s = E.sets[k];
    s.status = 'em-andamento'; s.respostas = {}; s.idx = 0; s.resultado = null;
    s.fim = Date.now() + DURACAO_MS;
    E.atual = k; E.tela = 'prova'; gradeAberta = false; pendente = null;
    salvar(); render(); topoRolagem();
  }
  function continuar() {
    const k = E.sets.findIndex(s => s.status === 'em-andamento');
    if (k >= 0) { E.atual = k; E.tela = 'prova'; }
    else {
      const p = E.sets.findIndex(s => s.status !== 'finalizada');
      if (p < 0) E.tela = 'geral'; else { E.atual = p; E.tela = 'intro'; }
    }
    salvar(); render(); topoRolagem();
  }
  async function reiniciar() {
    const ok = await confirmar({
      titulo: 'Reiniciar este set?',
      texto: 'As respostas, o progresso e o cronômetro deste set serão zerados. Os resultados dos sets anteriores são mantidos.',
      ok: 'Reiniciar set', cancelar: 'Cancelar'
    });
    if (!ok) return;
    const s = E.sets[E.atual];
    E.sets[E.atual] = Object.assign(novoSet(), { status: 'reiniciada', tentativas: (s.tentativas || 0) + 1 });
    E.tela = 'intro'; gradeAberta = false; pendente = null;
    salvar(); render(); topoRolagem();
  }
  async function finalizar() {
    const k = E.atual, c = calcSet(k);
    const ok = await confirmar({
      titulo: 'Finalizar este set?',
      texto: (c.brancas ? `Ainda há ${c.brancas} questão(ões) sem resposta; elas serão contabilizadas separadamente. ` : '') +
        'Depois de finalizar, as respostas deste set não poderão mais ser alteradas.',
      ok: 'Finalizar set', cancelar: 'Continuar respondendo'
    });
    if (!ok) return;
    const s = E.sets[k];
    const resta = Math.max(0, s.fim - Date.now());
    const c2 = calcSet(k);
    s.status = 'finalizada';
    s.resultado = {
      total: c2.total, acertos: c2.acertos, erros: c2.erros, brancas: c2.brancas, pct: c2.pct,
      porTema: Object.values(c2.porTema), tempoMs: DURACAO_MS - resta, finalizadaEm: Date.now()
    };
    E.tela = 'resultado'; gradeAberta = false; pendente = null;
    salvar(); render(); topoRolagem();
  }
  async function apagarTudo() {
    const ok = await confirmar({
      titulo: 'Apagar todo o histórico?',
      texto: 'Todas as respostas, resultados e o tempo de todos os sets serão apagados. A preferência de tema é mantida. Esta ação não pode ser desfeita.',
      ok: 'Apagar tudo', cancelar: 'Cancelar'
    });
    if (!ok) return;
    E = estadoInicial(); gradeAberta = false; pendente = null;
    salvar(); render(); topoRolagem();
  }

  function podeEditar() {
    const s = E.sets[E.atual];
    return E.tela === 'prova' && s && s.status === 'em-andamento';
  }
  function questaoAtual() { const s = E.sets[E.atual]; return POR_ID[SETS[E.atual][s.idx]]; }
  function responder(fn) {
    if (!podeEditar()) return;
    const set = E.sets[E.atual], q = questaoAtual();
    const antes = statusQ(q, set.respostas[q.id]);
    const a = set.respostas[q.id] || (set.respostas[q.id] = {});
    fn(q, a);
    const depois = statusQ(q, a);
    salvar();
    renderTopo();
    renderMain((depois === 'c' || depois === 'w') && antes !== depois);
    tick();
  }
  function mover(delta) {
    pendente = null;
    if (E.tela === 'revisao') {
      E.rev.idx = Math.min(SETS[E.rev.k].length - 1, Math.max(0, E.rev.idx + delta));
    } else {
      const s = E.sets[E.atual];
      s.idx = Math.min(SETS[E.atual].length - 1, Math.max(0, s.idx + delta));
    }
    salvar(); render(); topoRolagem();
  }
  function irPara(i) {
    pendente = null;
    if (E.tela === 'revisao') E.rev.idx = i; else E.sets[E.atual].idx = i;
    salvar(); render(); topoRolagem();
  }

  /* delegação de cliques */
  document.addEventListener('click', ev => {
    const b = ev.target.closest('[data-acao]');
    if (!b || b.disabled) return;
    const i = b.dataset.i != null ? +b.dataset.i : null;
    switch (b.dataset.acao) {
      case 'tema': aplicarTema(temaAtual() === 'escuro' ? 'claro' : 'escuro'); renderTopo(); break;
      case 'home': E.tela = 'home'; salvar(); render(); topoRolagem(); break;
      case 'iniciar-home': iniciarSet(0); break;
      case 'continuar': continuar(); break;
      case 'iniciar-set': iniciarSet(E.atual); break;
      case 'reiniciar': reiniciar(); break;
      case 'finalizar': finalizar(); break;
      case 'apagar': apagarTudo(); break;
      case 'geral': E.tela = 'geral'; salvar(); render(); topoRolagem(); break;
      case 'ver-resultado': E.atual = i; E.tela = 'resultado'; salvar(); render(); topoRolagem(); break;
      case 'proximo-set': E.atual = Math.min(SETS.length - 1, E.atual + 1); E.tela = 'intro'; salvar(); render(); topoRolagem(); break;
      case 'revisar': E.rev = { k: E.atual, idx: i }; E.tela = 'revisao'; gradeAberta = false; salvar(); render(); topoRolagem(); break;
      case 'voltar-resultado': E.tela = 'resultado'; gradeAberta = false; salvar(); render(); topoRolagem(); break;
      case 'grade': gradeAberta = !gradeAberta; renderTopo(); renderMain(); break;
      case 'ant': mover(-1); break;
      case 'prox': mover(1); break;
      case 'ir': irPara(i); break;

      /* respostas */
      case 'r-esc': responder((q, a) => {
        const need = q.precisa || 1;
        if (need === 1) a.sel = [i];
        else {
          a.sel = a.sel || [];
          const k = a.sel.indexOf(i);
          if (k >= 0) a.sel.splice(k, 1); else if (a.sel.length < need) a.sel.push(i);
        }
      }); break;
      case 'lac': responder((q, a) => { a.sel = a.sel || Array(q.correta.length).fill(null); a.sel[+b.dataset.b] = i; }); break;
      case 'yn': responder((q, a) => { a.sel = a.sel || Array(q.itens.length).fill(null); a.sel[+b.dataset.r] = +b.dataset.v; }); break;
      case 'rel-e':
      case 'rel-d': {
        const lado = b.dataset.acao === 'rel-e' ? 'E' : 'D';
        if (!podeEditar()) break;
        if (!pendente || pendente.lado === lado) {                // (re)seleciona no mesmo lado
          const cancelar = pendente && pendente.lado === lado && pendente.i === i;
          pendente = cancelar ? null : { lado, i };
          if (cancelar && lado === 'E') {                          // clicar de novo num item conectado desfaz a ligação
            responder((q, a) => { a.par = a.par || Array(q.esq.length).fill(null); a.par[i] = null; });
          } else { renderMain(); }
        } else {
          const l = lado === 'E' ? i : pendente.i, r = lado === 'D' ? i : pendente.i;
          pendente = null;
          responder((q, a) => {
            a.par = a.par || Array(q.esq.length).fill(null);
            const prev = a.par.indexOf(r); if (prev >= 0) a.par[prev] = null;   // cada opção liga a um só item
            a.par[l] = r;
          });
        }
        break;
      }
    }
  });

  /* ============================================================== inicialização */
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
  window.addEventListener('pageshow', tick);
  render();
  setInterval(tick, 250);
})();
