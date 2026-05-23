const API_BASE = "/api";
const statusLabels = ["Aberto", "Em atendimento", "Resolvido"];

const form = document.querySelector("#ticketForm");
const formFeedback = document.querySelector("#formFeedback");
const ticketList = document.querySelector("#ticketList");
const ticketTemplate = document.querySelector("#ticketTemplate");
const statusChart = document.querySelector("#statusChart");
const statusFilter = document.querySelector("#statusFilter");
const priorityFilter = document.querySelector("#priorityFilter");
const searchInput = document.querySelector("#searchInput");
const lastUpdate = document.querySelector("#lastUpdate");
const seedButton = document.querySelector("#seedButton");
const clearButton = document.querySelector("#clearButton");
const apiStatus = document.querySelector("#apiStatus");
const submitButton = form.querySelector("button[type='submit']");

let tickets = [];

initialize();

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  setFeedback("");

  if (!form.checkValidity()) {
    setFeedback("Preencha todos os campos obrigatórios antes de cadastrar.");
    form.reportValidity();
    return;
  }

  const formData = new FormData(form);
  const payload = {
    requester: clean(formData.get("requester")),
    profile: formData.get("profile"),
    title: clean(formData.get("title")),
    category: formData.get("category"),
    locationType: formData.get("locationType"),
    location: clean(formData.get("location")),
    equipment: clean(formData.get("equipment")) || "Não informado",
    priority: formData.get("priority"),
    description: clean(formData.get("description"))
  };

  try {
    setBusy(true);
    const createdTicket = await apiRequest("/tickets", {
      method: "POST",
      body: JSON.stringify(payload)
    });

    tickets = [createdTicket, ...tickets];
    form.reset();
    setFeedback("Chamado cadastrado com sucesso na API.", "success");
    setApiStatus("API conectada", "online");
    render();
  } catch (error) {
    setFeedback(error.message || "Não foi possível cadastrar o chamado.");
    setApiStatus("API indisponível", "offline");
  } finally {
    setBusy(false);
  }
});

ticketList.addEventListener("change", async (event) => {
  if (!event.target.classList.contains("status-select")) {
    return;
  }

  const ticketId = Number(event.target.dataset.id);
  const previousTickets = structuredClone(tickets);
  const nextStatus = event.target.value;

  tickets = tickets.map((ticket) => {
    if (ticket.id !== ticketId) {
      return ticket;
    }

    return {
      ...ticket,
      status: nextStatus,
      resolvedAt: nextStatus === "Resolvido" ? ticket.resolvedAt || new Date().toISOString() : null
    };
  });
  render();

  try {
    await apiRequest(`/tickets/${ticketId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status: nextStatus })
    });
    await refreshTickets();
    setApiStatus("Status salvo na API", "online");
  } catch (error) {
    tickets = previousTickets;
    render();
    setFeedback(error.message || "Não foi possível atualizar o status.");
    setApiStatus("API indisponível", "offline");
  }
});

[statusFilter, priorityFilter, searchInput].forEach((control) => {
  control.addEventListener("input", renderTickets);
});

seedButton.addEventListener("click", async () => {
  try {
    setBusy(true);
    tickets = await apiRequest("/tickets/reset", { method: "POST" });
    setFeedback("Dados simulados restaurados no servidor.", "success");
    setApiStatus("API conectada", "online");
    render();
  } catch (error) {
    setFeedback(error.message || "Não foi possível restaurar os dados.");
    setApiStatus("API indisponível", "offline");
  } finally {
    setBusy(false);
  }
});

clearButton.addEventListener("click", async () => {
  const confirmed = window.confirm("Deseja limpar todos os chamados cadastrados?");
  if (!confirmed) {
    return;
  }

  try {
    setBusy(true);
    tickets = await apiRequest("/tickets", { method: "DELETE" });
    setFeedback("Chamados removidos do servidor.", "success");
    setApiStatus("API conectada", "online");
    render();
  } catch (error) {
    setFeedback(error.message || "Não foi possível limpar os chamados.");
    setApiStatus("API indisponível", "offline");
  } finally {
    setBusy(false);
  }
});

async function initialize() {
  renderLoading();

  try {
    await apiRequest("/health");
    await refreshTickets();
    setApiStatus("API conectada", "online");
  } catch (error) {
    tickets = [];
    render();
    setApiStatus("API indisponível", "offline");
    setFeedback("Inicie o servidor com npm start para carregar dados dinâmicos.");
  }
}

async function refreshTickets() {
  tickets = await apiRequest("/tickets");
  render();
}

async function apiRequest(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      ...options.headers
    },
    ...options
  });

  const contentType = response.headers.get("content-type") || "";
  const data = contentType.includes("application/json") ? await response.json() : null;

  if (!response.ok) {
    throw new Error(data?.message || "Erro ao comunicar com a API.");
  }

  return data;
}

function render() {
  renderMetrics();
  renderChart();
  renderTickets();
  updateLastUpdate();
}

function renderLoading() {
  const loading = document.createElement("p");
  loading.className = "empty-state";
  loading.textContent = "Carregando chamados da API...";
  ticketList.replaceChildren(loading);
}

function renderMetrics() {
  const totals = getTotals();
  document.querySelector("#totalTickets").textContent = tickets.length;
  document.querySelector("#openTickets").textContent = totals["Aberto"];
  document.querySelector("#progressTickets").textContent = totals["Em atendimento"];
  document.querySelector("#resolvedTickets").textContent = totals["Resolvido"];
  document.querySelector("#highTickets").textContent = tickets.filter((ticket) => ticket.priority === "Alta").length;
}

function renderChart() {
  const totals = getTotals();
  const max = Math.max(...Object.values(totals), 1);

  statusChart.replaceChildren(
    ...statusLabels.map((status) => {
      const row = document.createElement("div");
      const fill = document.createElement("div");
      const track = document.createElement("div");
      const label = document.createElement("span");
      const count = document.createElement("strong");

      row.className = "chart-row";
      track.className = "chart-track";
      fill.className = `chart-fill ${getStatusClass(status)}`;
      fill.style.width = `${(totals[status] / max) * 100}%`;
      label.textContent = status;
      count.textContent = totals[status];

      track.append(fill);
      row.append(label, track, count);
      return row;
    })
  );
}

function renderTickets() {
  const filteredTickets = getFilteredTickets();

  if (filteredTickets.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "Nenhum chamado encontrado para os filtros selecionados.";
    ticketList.replaceChildren(empty);
    return;
  }

  const cards = filteredTickets.map((ticket) => {
    const card = ticketTemplate.content.firstElementChild.cloneNode(true);
    const statusSelect = card.querySelector(".status-select");
    const priorityBadge = card.querySelector(".priority-badge");

    card.querySelector(".ticket-id").textContent = `Chamado #${ticket.id}`;
    card.querySelector("h3").textContent = ticket.title;
    card.querySelector(".ticket-description").textContent = ticket.description;
    card.querySelector(".requester").textContent = `${ticket.requester} (${ticket.profile})`;
    card.querySelector(".category").textContent = ticket.category;
    card.querySelector(".location").textContent = `${ticket.locationType}: ${ticket.location}`;
    card.querySelector(".equipment").textContent = ticket.equipment;
    card.querySelector(".created").textContent = formatDate(ticket.createdAt);
    card.querySelector(".resolved").textContent = ticket.resolvedAt ? formatDate(ticket.resolvedAt) : "Pendente";

    priorityBadge.textContent = ticket.priority;
    priorityBadge.classList.add(getPriorityClass(ticket.priority));

    statusSelect.value = ticket.status;
    statusSelect.dataset.id = ticket.id;

    return card;
  });

  ticketList.replaceChildren(...cards);
}

function updateLastUpdate() {
  const latest = [...tickets].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0];
  lastUpdate.textContent = latest ? `Último chamado: ${formatDate(latest.createdAt)}` : "Sem atualizações";
}

function getFilteredTickets() {
  const status = statusFilter.value;
  const priority = priorityFilter.value;
  const search = searchInput.value.trim().toLowerCase();

  return [...tickets]
    .filter((ticket) => status === "Todos" || ticket.status === status)
    .filter((ticket) => priority === "Todas" || ticket.priority === priority)
    .filter((ticket) => {
      if (!search) {
        return true;
      }

      return [ticket.title, ticket.location, ticket.requester, ticket.category, ticket.description]
        .join(" ")
        .toLowerCase()
        .includes(search);
    })
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

function getTotals() {
  return statusLabels.reduce((summary, status) => {
    summary[status] = tickets.filter((ticket) => ticket.status === status).length;
    return summary;
  }, {});
}

function setBusy(isBusy) {
  submitButton.disabled = isBusy;
  seedButton.disabled = isBusy;
  clearButton.disabled = isBusy;
}

function setFeedback(message, type = "error") {
  formFeedback.textContent = message;
  formFeedback.classList.toggle("success", type === "success");
}

function setApiStatus(message, type) {
  apiStatus.textContent = message;
  apiStatus.className = `server-status ${type}`;
}

function clean(value) {
  return String(value || "").trim();
}

function formatDate(value) {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short"
  }).format(new Date(value));
}

function getPriorityClass(priority) {
  const classes = {
    Baixa: "low",
    Média: "medium",
    Alta: "high"
  };

  return classes[priority] || "low";
}

function getStatusClass(status) {
  const classes = {
    Aberto: "open",
    "Em atendimento": "progress",
    Resolvido: "resolved"
  };

  return classes[status] || "open";
}
