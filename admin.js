
const ADMIN_UID =
  "3e4d504e-d987-4c98-b9d9-aaa0b9098bd2";

const el = id => document.getElementById(id);

let dadosPresentes = [];
let ocupado = false;
let versaoSessao = 0;

async function verificarAcesso() {
  const versao = ++versaoSessao;

  const { data, error } =
    await supabaseClient.auth.getUser();

  if (versao !== versaoSessao) return;

  const autorizado =
    !error && data.user?.id === ADMIN_UID;

  el("area-login").hidden = autorizado;
  el("area-admin").hidden = !autorizado;

  if (autorizado) {
    await carregarDados();
  } else {
    dadosPresentes = [];
    el("tabela-presentes").replaceChildren();
    ["total", "disponiveis", "reservados", "recebidos"]
      .forEach(id => el(id).textContent = "—");
  }
}

el("form-login").addEventListener(
  "submit", async event => {
    event.preventDefault();

    el("entrar").disabled = true;
    el("mensagem-login").textContent = "Entrando...";

    try {
      const { data, error } =
        await supabaseClient.auth.signInWithPassword({
          email: el("email").value.trim(),
          password: el("senha").value
        });

      if (error) {
        el("mensagem-login").textContent =
          "E-mail ou senha inválidos.";
        return;
      }

      if (data.user?.id !== ADMIN_UID) {
        await supabaseClient.auth.signOut();

        el("mensagem-login").textContent =
          "Acesso não autorizado.";
        return;
      }

      el("form-login").reset();
      el("mensagem-login").textContent = "";

      await verificarAcesso();

    } catch {
      el("mensagem-login").textContent =
        "Erro de conexão. Tente novamente.";
    } finally {
      el("entrar").disabled = false;
    }
  }
);

el("sair").onclick = async () => {
  const { error } =
    await supabaseClient.auth.signOut();

  if (error) {
    el("mensagem-admin").textContent =
      "Não foi possível encerrar a sessão.";
    return;
  }

  await verificarAcesso();
};

async function carregarDados() {
  const versao = versaoSessao;

  el("mensagem-admin").textContent =
    "Carregando presentes...";

  try {
    const [presentes, reservas] =
      await Promise.all([
        supabaseClient
          .from("presentes")
          .select("id,nome,categoria,recebido")
          .order("id"),

        supabaseClient
          .from("reservas")
          .select("id,presente_id,nome_convidado,data_reserva")
      ]);

    if (versao !== versaoSessao) return;

    if (presentes.error || reservas.error) {
      throw new Error("Falha na consulta");
    }

    const mapaReservas = new Map(
      reservas.data.map(r => [
        String(r.presente_id), r
      ])
    );

    dadosPresentes = presentes.data.map(p => ({
      ...p,
      reserva: mapaReservas.get(String(p.id)) || null
    }));

    atualizarIndicadores();
    criarFiltroCategorias();
    exibirTabela();

    el("mensagem-admin").textContent = "";

  } catch {
    if (versao !== versaoSessao) return;

    dadosPresentes = [];
    atualizarIndicadores();
    exibirTabela();

    el("mensagem-admin").textContent =
      "Não foi possível carregar os dados.";
  }
}

function obterStatus(p) {
  if (p.recebido) return "Recebido";
  if (p.reserva) return "Reservado";
  return "Disponível";
}

function atualizarIndicadores() {
  el("total").textContent = dadosPresentes.length;

  el("disponiveis").textContent =
    dadosPresentes.filter(
      p => obterStatus(p) === "Disponível"
    ).length;

  el("reservados").textContent =
    dadosPresentes.filter(
      p => obterStatus(p) === "Reservado"
    ).length;

  el("recebidos").textContent =
    dadosPresentes.filter(
      p => obterStatus(p) === "Recebido"
    ).length;
}

function criarFiltroCategorias() {
  const select = el("filtro-categoria");
  const anterior = select.value;

  select.replaceChildren(
    new Option("Todas as categorias", "Todos")
  );

  const categorias = [
    ...new Set(
      dadosPresentes.map(p => p.categoria)
    )
  ];

  categorias.forEach(categoria => {
    select.add(new Option(categoria, categoria));
  });

  if (categorias.includes(anterior)) {
    select.value = anterior;
  }
}

function normalizar(texto) {
  return String(texto || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function filtrarPresentes() {
  const busca = normalizar(el("busca").value);
  const categoria = el("filtro-categoria").value;
  const status = el("filtro-status").value;

  return dadosPresentes.filter(p => {
    const texto = normalizar(
      p.nome + " " +
      (p.reserva?.nome_convidado || "")
    );

    return texto.includes(busca) &&
      (categoria === "Todos" ||
        p.categoria === categoria) &&
      (status === "Todos" ||
        obterStatus(p) === status);
  });
}

function formatarData(data) {
  if (!data) return "—";

  return new Date(data).toLocaleString("pt-BR", {
    timeZone: "America/Fortaleza"
  });
}

function exibirTabela() {
  const tabela = el("tabela-presentes");
  tabela.replaceChildren();

  filtrarPresentes().forEach(p => {
    const linha = document.createElement("tr");

    const valores = [
      p.nome,
      p.categoria,
      p.reserva?.nome_convidado || "—",
      formatarData(p.reserva?.data_reserva),
      obterStatus(p)
    ];

    valores.forEach(valor => {
      const celula = document.createElement("td");
      celula.textContent = valor;
      linha.appendChild(celula);
    });

    const acoes = document.createElement("td");

    const receber = document.createElement("button");

    receber.className = "botao";
    receber.textContent = p.recebido
      ? "Desmarcar recebido"
      : "Marcar recebido";

    receber.onclick = () => alterarRecebido(p);

    acoes.appendChild(receber);

    if (p.reserva && !p.recebido) {
      const cancelar = document.createElement("button");

      cancelar.className = "botao botao-cancelar";
      cancelar.textContent = "Cancelar reserva";

      cancelar.onclick = () => cancelarReserva(p);

      acoes.appendChild(cancelar);
    }

    linha.appendChild(acoes);
    tabela.appendChild(linha);
  });
}

async function alterarRecebido(p) {
  if (ocupado) return;

  const acao = p.recebido
    ? "Desmarcar como recebido"
    : "Marcar como recebido";

  if (!confirm(`${acao}: ${p.nome}?`)) return;

  ocupado = true;

  try {
    const { data, error } = await supabaseClient
      .from("presentes")
      .update({ recebido: !p.recebido })
      .eq("id", p.id)
      .eq("recebido", p.recebido)
      .select("id")
      .single();

    if (error || !data) {
      throw new Error("Alteração não confirmada");
    }

    await carregarDados();

  } catch {
    el("mensagem-admin").textContent =
      "Não foi possível alterar o presente.";
  } finally {
    ocupado = false;
  }
}

async function cancelarReserva(p) {
  if (ocupado || !p.reserva || p.recebido) return;

  if (!confirm(
    `Cancelar a reserva de ${p.nome}?`
  )) return;

  ocupado = true;

  try {
    const { data, error } = await supabaseClient
      .from("reservas")
      .delete()
      .eq("id", p.reserva.id)
      .eq("presente_id", p.id)
      .select("id")
      .single();

    if (error || !data) {
      throw new Error("Cancelamento não confirmado");
    }

    await carregarDados();

  } catch {
    el("mensagem-admin").textContent =
      "Não foi possível cancelar a reserva.";
  } finally {
    ocupado = false;
  }
}

function protegerCSV(valor) {
  let texto = String(valor ?? "");

  if (/^[\s\uFEFF]*[=+\-@]/.test(texto) ||
      /^[\t\r\n]/.test(texto)) {
    texto = "'" + texto;
  }

  return '"' + texto.replace(/"/g, '""') + '"';
}

function exportarLista() {
  const linhas = [[
    "Presente",
    "Categoria",
    "Convidado",
    "Data da reserva",
    "Status"
  ]];

  dadosPresentes.forEach(p => {
    linhas.push([
      p.nome,
      p.categoria,
      p.reserva?.nome_convidado || "",
      formatarData(p.reserva?.data_reserva),
      obterStatus(p)
    ]);
  });

  const csv = "\uFEFF" + linhas
    .map(linha =>
      linha.map(protegerCSV).join(";")
    )
    .join("\r\n");

  const arquivo = new Blob([csv], {
    type: "text/csv;charset=utf-8;"
  });

  const url = URL.createObjectURL(arquivo);
  const link = document.createElement("a");

  link.href = url;
  link.download = "presentes-nosso-novo-lar.csv";

  document.body.appendChild(link);
  link.click();
  link.remove();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

el("busca").addEventListener(
  "input", exibirTabela
);

el("filtro-categoria").addEventListener(
  "change", exibirTabela
);

el("filtro-status").addEventListener(
  "change", exibirTabela
);

el("atualizar").onclick = carregarDados;
el("exportar").onclick = exportarLista;

supabaseClient.auth.onAuthStateChange(
  (evento) => {
    if (evento === "SIGNED_OUT") {
      versaoSessao++;
      dadosPresentes = [];
      el("tabela-presentes").replaceChildren();
      el("area-admin").hidden = true;
      el("area-login").hidden = false;
    }
  }
);

verificarAcesso();
