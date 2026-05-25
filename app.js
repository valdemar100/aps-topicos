const API_BASE = "/api";
const SESSION_KEY = "campusflow360:user";
const statusLabels = ["Aberto", "Em atendimento", "Resolvido"];
const fallbackSlaRules = {
  Alta: 4,
  Média: 24,
  Baixa: 48
};

const loginScreen = document.querySelector("#loginScreen");
const appView = document.querySelector("#appView");
const loginForm = document.querySelector("#loginForm");
const loginEmail = document.querySelector("#loginEmail");
const loginPassword = document.querySelector("#loginPassword");
const loginFeedback = document.querySelector("#loginFeedback");
const demoAccess = document.querySelector(".demo-access");
const logoutButton = document.querySelector("#logoutButton");
const userBadge = document.querySelector("#userBadge");
const pageTitle = document.querySelector("#pageTitle");
const roleSubtitle = document.querySelector("#roleSubtitle");
const totalMetricLabel = document.querySelector("#totalMetricLabel");
const trackingEyebrow = document.querySelector("#trackingEyebrow");
const trackingTitle = document.querySelector("#trackingTitle");
const contentGrid = document.querySelector("#contentGrid");
const reportSummary = document.querySelector("#reportSummary");
const statusDonut = document.querySelector("#statusDonut");
const statusLegend = document.querySelector("#statusLegend");
const categoryChart = document.querySelector("#categoryChart");
const locationChart = document.querySelector("#locationChart");

const form = document.querySelector("#ticketForm");
const formFeedback = document.querySelector("#formFeedback");
const requesterInput = document.querySelector("#requester");
const profileSelect = document.querySelector("#profile");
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
let analytics = null;
let currentUser = loadSession();

initialize();

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  loginFeedback.textContent = "";

  if (!loginForm.checkValidity()) {
    loginFeedback.textContent = "Informe e-mail e senha para entrar.";
    loginForm.reportValidity();
    return;
  }

  try {
    const user = await apiRequest("/login", {
      method: "POST",
      body: JSON.stringify({
        email: loginEmail.value,
        password: loginPassword.value
      })
    });
    currentUser = user;
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(user));
    showApp();
    await refreshDashboard();
  } catch (error) {
    loginFeedback.textContent = error.message || "Não foi possível fazer login.";
  }
});

demoAccess.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-email]");
  if (!button) {
    return;
  }

  loginEmail.value = button.dataset.email;
  loginPassword.value = button.dataset.password;
  loginForm.requestSubmit();
});

logoutButton.addEventListener("click", () => {
  currentUser = null;
  sessionStorage.removeItem(SESSION_KEY);
  tickets = [];
  analytics = null;
  showLogin();
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  setFeedback("");

  if (!currentUser) {
    setFeedback("Faça login antes de abrir um chamado.");
    return;
  }

  if (!form.checkValidity()) {
    setFeedback("Preencha todos os campos obrigatórios antes de cadastrar.");
    form.reportValidity();
    return;
  }

  const formData = new FormData(form);
  const payload = {
    requester: currentUser.name,
    profile: currentUser.profile,
    userId: currentUser.id,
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
    await apiRequest("/tickets", {
      method: "POST",
      body: JSON.stringify(payload)
    });

    form.reset();
    applyRoleInterface();
    setFeedback("Chamado cadastrado com sucesso.", "success");
    setApiStatus("API conectada", "online");
    await refreshDashboard();
  } catch (error) {
    setFeedback(error.message || "Não foi possível cadastrar o chamado.");
    setApiStatus("API indisponível", "offline");
  } finally {
    setBusy(false);
  }
});

ticketList.addEventListener("change", async (event) => {
  if (!event.target.classList.contains("status-select") || !isAdmin()) {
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
    await refreshDashboard();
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
  if (!isAdmin()) {
    return;
  }

  try {
    setBusy(true);
    await apiRequest("/tickets/reset", { method: "POST" });
    setFeedback("Dados simulados restaurados no servidor.", "success");
    setApiStatus("API conectada", "online");
    await refreshDashboard();
  } catch (error) {
    setFeedback(error.message || "Não foi possível restaurar os dados.");
    setApiStatus("API indisponível", "offline");
  } finally {
    setBusy(false);
  }
});

clearButton.addEventListener("click", async () => {
  if (!isAdmin()) {
    return;
  }

  const confirmed = window.confirm("Deseja limpar todos os chamados cadastrados?");
  if (!confirmed) {
    return;
  }

  try {
    setBusy(true);
    await apiRequest("/tickets", { method: "DELETE" });
    setFeedback("Chamados removidos do servidor.", "success");
    setApiStatus("API conectada", "online");
    await refreshDashboard();
  } catch (error) {
    setFeedback(error.message || "Não foi possível limpar os chamados.");
    setApiStatus("API indisponível", "offline");
  } finally {
    setBusy(false);
  }
});

async function initialize() {
  try {
    await apiRequest("/health");
    if (currentUser) {
      showApp();
      await refreshDashboard();
    } else {
      showLogin();
    }
  } catch (error) {
    currentUser = null;
    showLogin();
    loginFeedback.textContent = "API indisponível. Inicie o servidor com npm start.";
  }
}

function showLogin() {
  loginScreen.hidden = false;
  appView.hidden = true;
  loginPassword.value = "";
}

function showApp() {
  loginScreen.hidden = true;
  appView.hidden = false;
  renderLoading();
  applyRoleInterface();
  setApiStatus("API conectada", "online");
}

function applyRoleInterface() {
  const admin = isAdmin();
  document.body.dataset.role = currentUser?.role || "guest";
  userBadge.textContent = `${currentUser.name} • ${currentUser.label}`;

  requesterInput.value = currentUser.name;
  requesterInput.readOnly = true;
  profileSelect.value = currentUser.profile;
  profileSelect.disabled = true;

  document.querySelectorAll(".admin-only").forEach((element) => {
    element.hidden = !admin;
  });

  form.hidden = admin;
  contentGrid.classList.toggle("admin-mode", admin);
  totalMetricLabel.textContent = admin ? "Total" : "Meus chamados";
  pageTitle.textContent = admin ? "Painel administrativo" : "Portal do solicitante";
  roleSubtitle.textContent = admin ? "Gestão de suporte" : currentUser.profile;
  trackingEyebrow.textContent = admin ? "Operação" : "Minha área";
  trackingTitle.textContent = admin ? "Acompanhamento geral" : "Meus chamados";
}

async function refreshDashboard() {
  const [ticketData, analyticsData] = await Promise.all([
    apiRequest("/tickets"),
    apiRequest("/analytics")
  ]);
  tickets = ticketData;
  analytics = analyticsData;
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
  renderAnalytics();
  renderReportDashboard();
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
  const scopeTickets = getScopeTickets();
  const totals = getTotals(scopeTickets);
  const metrics = analytics?.metrics;

  document.querySelector("#totalTickets").textContent = isAdmin() ? metrics?.total ?? scopeTickets.length : scopeTickets.length;
  document.querySelector("#openTickets").textContent = isAdmin() ? metrics?.open ?? totals["Aberto"] : totals["Aberto"];
  document.querySelector("#progressTickets").textContent = isAdmin() ? metrics?.progress ?? totals["Em atendimento"] : totals["Em atendimento"];
  document.querySelector("#resolvedTickets").textContent = isAdmin() ? metrics?.resolved ?? totals["Resolvido"] : totals["Resolvido"];
  document.querySelector("#highTickets").textContent = scopeTickets.filter((ticket) => ticket.priority === "Alta").length;

  if (isAdmin()) {
    document.querySelector("#avgResolution").textContent = `${metrics?.avgResolutionHours ?? 0}h`;
    document.querySelector("#overdueTickets").textContent = metrics?.overdue ?? getOverdueCount(scopeTickets);
    document.querySelector("#defectiveEquipment").textContent = metrics?.defectiveEquipment ?? getDefectiveEquipmentCount(scopeTickets);
    document.querySelector("#forecastDemand").textContent = metrics?.forecastNext7Days ?? 0;
  }
}

function renderAnalytics() {
  if (!isAdmin()) {
    return;
  }

  const topCategory = analytics?.topCategory || { label: "Sem dados", count: 0 };
  const topLocation = analytics?.topLocation || { label: "Sem dados", count: 0 };
  document.querySelector("#topCategory").textContent = `${topCategory.label} (${topCategory.count})`;
  document.querySelector("#topLocation").textContent = `${topLocation.label} (${topLocation.count})`;
  document.querySelector("#slaSummary").textContent = buildSlaSummary();

  renderInsightList("#recurringList", analytics?.recurringProblems || [], "Nenhuma recorrência encontrada.", (item) => `${item.label}: ${item.count} chamado(s)`);
  renderInsightList("#equipmentList", analytics?.equipmentIssues || [], "Nenhum equipamento ativo com defeito.", (item) => `#${item.id} - ${item.equipment} em ${item.location} (${item.priority})`);
  renderInsightList("#overdueList", analytics?.overdueTickets || [], "Nenhum chamado fora do SLA.", (item) => `#${item.id} - ${item.title}: ${item.ageHours}h / SLA ${item.slaHours}h`);
}

function renderReportDashboard() {
  if (!isAdmin()) {
    return;
  }

  reportSummary.textContent = analytics?.reportSummary || "Sem dados suficientes para gerar relatório.";
  renderDonutChart(analytics?.distributions?.byStatus || []);
  renderBarChart(categoryChart, analytics?.distributions?.byCategory || []);
  renderBarChart(locationChart, analytics?.distributions?.byLocation || []);
}

function renderDonutChart(items) {
  const total = items.reduce((sum, item) => sum + item.count, 0);
  const colors = {
    Aberto: "#b98218",
    "Em atendimento": "#356c9f",
    Resolvido: "#1f6f5b"
  };

  if (!total) {
    statusDonut.style.background = "#eef3ed";
    statusDonut.dataset.total = "0";
    statusDonut.textContent = "";
    statusLegend.replaceChildren();
    return;
  }

  let current = 0;
  const segments = items.map((item) => {
    const start = current;
    const end = current + (item.count / total) * 100;
    current = end;
    return `${colors[item.label] || "#5e6a63"} ${start}% ${end}%`;
  });

  statusDonut.style.background = `conic-gradient(${segments.join(", ")})`;
  statusDonut.dataset.total = String(total);
  statusDonut.textContent = "";
  statusLegend.replaceChildren(
    ...items.map((item) => {
      const li = document.createElement("li");
      const swatch = document.createElement("span");
      swatch.style.background = colors[item.label] || "#5e6a63";
      li.append(swatch, document.createTextNode(`${item.label}: ${item.count}`));
      return li;
    })
  );
}

function renderBarChart(container, items) {
  const max = Math.max(...items.map((item) => item.count), 1);

  if (!items.length) {
    const empty = document.createElement("p");
    empty.className = "empty-chart";
    empty.textContent = "Sem dados para exibir.";
    container.replaceChildren(empty);
    return;
  }

  container.replaceChildren(
    ...items.map((item) => {
      const row = document.createElement("div");
      const label = document.createElement("span");
      const track = document.createElement("div");
      const fill = document.createElement("strong");
      const count = document.createElement("em");

      row.className = "bar-row";
      label.textContent = item.label;
      track.className = "bar-track";
      fill.style.width = `${(item.count / max) * 100}%`;
      count.textContent = item.count;

      track.append(fill);
      row.append(label, track, count);
      return row;
    })
  );
}

function renderInsightList(selector, items, emptyText, getText) {
  const list = document.querySelector(selector);

  if (!items.length) {
    const empty = document.createElement("li");
    empty.textContent = emptyText;
    list.replaceChildren(empty);
    return;
  }

  list.replaceChildren(
    ...items.map((item) => {
      const li = document.createElement("li");
      li.textContent = getText(item);
      return li;
    })
  );
}

function renderChart() {
  const totals = getTotals(getFilteredTickets(false));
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
  const filteredTickets = getFilteredTickets(true);

  if (filteredTickets.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = isAdmin() ? "Nenhum chamado encontrado para os filtros selecionados." : "Você ainda não possui chamados neste filtro.";
    ticketList.replaceChildren(empty);
    return;
  }

  const cards = filteredTickets.map((ticket) => {
    const card = ticketTemplate.content.firstElementChild.cloneNode(true);
    const statusSelect = card.querySelector(".status-select");
    const priorityBadge = card.querySelector(".priority-badge");
    const readonlyNote = card.querySelector(".readonly-note");
    const sla = getSlaInfo(ticket);

    card.querySelector(".ticket-id").textContent = `Chamado #${ticket.id}`;
    card.querySelector("h3").textContent = ticket.title;
    card.querySelector(".ticket-description").textContent = ticket.description;
    card.querySelector(".requester").textContent = `${ticket.requester} (${ticket.profile})`;
    card.querySelector(".category").textContent = ticket.category;
    card.querySelector(".location").textContent = `${ticket.locationType}: ${ticket.location}`;
    card.querySelector(".equipment").textContent = ticket.equipment;
    card.querySelector(".created").textContent = formatDate(ticket.createdAt);
    card.querySelector(".resolved").textContent = ticket.resolvedAt ? formatDate(ticket.resolvedAt) : "Pendente";
    card.querySelector(".sla").textContent = sla.label;

    if (sla.overdue) {
      card.classList.add("overdue");
      card.querySelector(".sla").classList.add("sla-warning");
    }

    priorityBadge.textContent = ticket.priority;
    priorityBadge.classList.add(getPriorityClass(ticket.priority));

    statusSelect.value = ticket.status;
    statusSelect.dataset.id = ticket.id;
    statusSelect.disabled = !isAdmin();
    readonlyNote.hidden = isAdmin();

    return card;
  });

  ticketList.replaceChildren(...cards);
}

function updateLastUpdate() {
  const latest = [...getScopeTickets()].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0];
  lastUpdate.textContent = latest ? `Último chamado: ${formatDate(latest.createdAt)}` : "Sem atualizações";
}

function getFilteredTickets(includeSearch) {
  const status = statusFilter.value;
  const priority = priorityFilter.value;
  const search = includeSearch ? searchInput.value.trim().toLowerCase() : "";

  return getScopeTickets()
    .filter((ticket) => status === "Todos" || ticket.status === status)
    .filter((ticket) => priority === "Todas" || ticket.priority === priority)
    .filter((ticket) => {
      if (!search) {
        return true;
      }

      return [ticket.title, ticket.location, ticket.requester, ticket.category, ticket.description, ticket.equipment]
        .join(" ")
        .toLowerCase()
        .includes(search);
    })
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

function getScopeTickets() {
  if (isAdmin()) {
    return [...tickets];
  }

  return tickets.filter((ticket) => {
    if (ticket.userId && ticket.userId === currentUser.id) {
      return true;
    }

    return ticket.requester === currentUser.name && ticket.profile === currentUser.profile;
  });
}

function getTotals(sourceTickets) {
  return statusLabels.reduce((summary, status) => {
    summary[status] = sourceTickets.filter((ticket) => ticket.status === status).length;
    return summary;
  }, {});
}

function getSlaInfo(ticket) {
  const slaRules = analytics?.slaRules || fallbackSlaRules;
  const slaHours = slaRules[ticket.priority] || 24;
  const endDate = ticket.resolvedAt || new Date().toISOString();
  const ageHours = diffHours(ticket.createdAt, endDate);

  if (ticket.status === "Resolvido") {
    return {
      overdue: false,
      label: `Resolvido em ${ageHours.toFixed(1)}h`
    };
  }

  const remaining = slaHours - ageHours;
  return {
    overdue: remaining < 0,
    label: remaining < 0 ? `SLA vencido há ${Math.abs(remaining).toFixed(1)}h` : `SLA restante ${remaining.toFixed(1)}h`
  };
}

function getOverdueCount(sourceTickets) {
  return sourceTickets.filter((ticket) => getSlaInfo(ticket).overdue).length;
}

function getDefectiveEquipmentCount(sourceTickets) {
  return sourceTickets.filter((ticket) => ticket.status !== "Resolvido" && ticket.equipment && ticket.equipment !== "Não informado").length;
}

function buildSlaSummary() {
  const rules = analytics?.slaRules || fallbackSlaRules;
  return `Alta: ${rules.Alta}h | Média: ${rules.Média}h | Baixa: ${rules.Baixa}h`;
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

function loadSession() {
  try {
    return JSON.parse(sessionStorage.getItem(SESSION_KEY));
  } catch {
    return null;
  }
}

function isAdmin() {
  return currentUser?.role === "admin";
}

function clean(value) {
  return String(value || "").trim();
}

function diffHours(start, end) {
  return (new Date(end).getTime() - new Date(start).getTime()) / 36e5;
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




