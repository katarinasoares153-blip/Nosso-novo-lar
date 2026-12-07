
let presentes = [];
let categoriaAtual = "Todos";
let presenteSelecionado = null;
let widgetId = null;
let tokenTurnstile = null;
let enviando = false;

const lista = document.getElementById("lista-presentes");
const categorias = document.getElementById("categorias");
const contador = document.getElementById("contador");
const modal = document.getElementById("modal-reserva");
const formulario = document.getElementById("form-reserva");
const mensagem = document.getElementById("mensagem-reserva");
const confirmar = document.getElementById("confirmar-reserva");

async function carregarPresentes() {
  const { data, error } = await supabaseClient
    .rpc("listar_presentes");

  if (error) {
    lista.textContent =
      "Não foi possível carregar os presentes. Tente novamente.";
    return;
  }

  presentes = data || [];
  criarCategorias();
  exibirPresentes();
}

function criarCategorias() {
  categorias.replaceChildren();

  const ambientes = [
    "Todos",
    ...new Set(presentes.map(p => p.categoria))
  ];

  ambientes.forEach(ambiente => {
    const botao = document.createElement("button");

    botao.textContent = ambiente;
    botao.type = "button";

    if (ambiente === categoriaAtual) {
      botao.classList.add("ativo");
    }

    botao.onclick = () => {
      categoriaAtual = ambiente;
      criarCategorias();
      exibirPresentes();
    };

    categorias.appendChild(botao);
  });
}

function exibirPresentes() {
  lista.replaceChildren();

  const filtrados = presentes.filter(p =>
    categoriaAtual === "Todos" ||
    p.categoria === categoriaAtual
  );

  const disponiveis = filtrados.filter(
    p => p.disponivel === true
  ).length;

  contador.textContent =
    `${disponiveis} de ${filtrados.length} presentes disponíveis`;

  filtrados.forEach(presente => {
    const card = document.createElement("article");
    card.className = "card-presente";

    if (!presente.disponivel) {
      card.classList.add("reservado");
    }

    if (presente.imagem) {
      const imagem = document.createElement("img");
      imagem.src = presente.imagem;
      imagem.alt = presente.nome;
      imagem.loading = "lazy";
      card.appendChild(imagem);
    } else {
      const ilustracao = document.createElement("div");
      ilustracao.textContent = "🎁";
      ilustracao.style.fontSize = "60px";
      ilustracao.style.padding = "20px";
      card.appendChild(ilustracao);
    }

    const titulo = document.createElement("h3");
    titulo.textContent = presente.nome;

    const status = document.createElement("span");
    status.className = "status";
    status.textContent = presente.disponivel
      ? "Disponível"
      : "Reservado";

    const botao = document.createElement("button");
    botao.className = "botao";
    botao.type = "button";
    botao.textContent = presente.disponivel
      ? "Reservar presente"
      : "Já reservado";

    botao.disabled = !presente.disponivel;

    botao.onclick = () => abrirReserva(presente);

    card.append(titulo, status, botao);
    lista.appendChild(card);
  });
}

function abrirReserva(presente) {
  presenteSelecionado = presente;
  tokenTurnstile = null;

  formulario.reset();
  mensagem.textContent = "";
  confirmar.disabled = true;

  document.getElementById(
    "presente-selecionado"
  ).textContent = presente.nome;

  modal.showModal();

  if (!window.turnstile) {
    mensagem.textContent =
      "Verificação de segurança indisponível. Feche e tente novamente.";
    return;
  }

  if (widgetId !== null) {
    window.turnstile.remove(widgetId);
    widgetId = null;
  }

  try {
    widgetId = window.turnstile.render(
      "#turnstile-container",
      {
        sitekey: TURNSTILE_SITE_KEY,
        theme: "light",
        size: "flexible",

        callback: function(token) {
          tokenTurnstile = token;
          confirmar.disabled = enviando;
        },

        "expired-callback": function() {
          tokenTurnstile = null;
          confirmar.disabled = true;
        },

        "error-callback": function() {
          tokenTurnstile = null;
          confirmar.disabled = true;
          mensagem.textContent =
            "Não foi possível validar a segurança.";
        }
      }
    );
  } catch {
    mensagem.textContent =
      "Erro na verificação de segurança.";
  }
}

document.getElementById("fechar-modal")
  .addEventListener("click", () => {
    if (!enviando) modal.close();
  });

modal.addEventListener("cancel", event => {
  if (enviando) event.preventDefault();
});

modal.addEventListener("close", () => {
  tokenTurnstile = null;

  if (widgetId !== null && window.turnstile) {
    window.turnstile.remove(widgetId);
    widgetId = null;
  }
});

formulario.addEventListener("submit", async event => {
  event.preventDefault();

  if (enviando) return;

  const nome = document.getElementById(
    "nome-convidado"
  ).value.trim();

  if (!nome || !presenteSelecionado) {
    mensagem.textContent = "Informe seu nome.";
    return;
  }

  if (!tokenTurnstile) {
    mensagem.textContent =
      "Conclua a verificação de segurança.";
    return;
  }

  enviando = true;
  confirmar.disabled = true;
  mensagem.textContent = "Confirmando sua reserva...";

  try {
    const resposta = await fetch(
      `${SUPABASE_URL}/functions/v1/${EDGE_FUNCTION_NAME}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "apikey": SUPABASE_PUBLISHABLE_KEY
        },
        body: JSON.stringify({
          presente_id: presenteSelecionado.id,
          nome: nome,
          token: tokenTurnstile
        })
      }
    );

    const resultado = await resposta.json();

    if (!resposta.ok || !resultado.sucesso) {
      mensagem.textContent =
        resultado.erro || "Não foi possível reservar.";

      if (resposta.status === 409) {
        await carregarPresentes();
      }

      return;
    }

    mensagem.textContent =
      "Presente reservado com sucesso! Muito obrigada pelo carinho.";

    presenteSelecionado.disponivel = false;
    exibirPresentes();

    setTimeout(() => {
      modal.close();
      carregarPresentes();
    }, 2200);

  } catch {
    mensagem.textContent =
      "Erro de conexão. Confira a disponibilidade antes de tentar novamente.";

    await carregarPresentes();

  } finally {
    enviando = false;
    tokenTurnstile = null;
    confirmar.disabled = true;

    if (widgetId !== null && window.turnstile) {
      window.turnstile.reset(widgetId);
    }
  }
});

carregarPresentes();
