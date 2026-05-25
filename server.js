const http = require("node:http");
const fs = require("node:fs/promises");
const path = require("node:path");

const PORT = Number(process.env.PORT || 3000);
const PUBLIC_DIR = __dirname;
const DATA_DIR = path.join(__dirname, "data");
const DATA_FILE = path.join(DATA_DIR, "tickets.json");

const SLA_HOURS = {
  Alta: 4,
  Média: 24,
  Baixa: 48
};

const demoUsers = [
  {
    id: "aluno-lucas",
    name: "Lucas Lima",
    email: "aluno@campusflow.com",
    password: "123456",
    role: "aluno",
    profile: "Aluno",
    label: "Aluno"
  },
  {
    id: "prof-mariana",
    name: "Mariana Sousa",
    email: "professor@campusflow.com",
    password: "123456",
    role: "professor",
    profile: "Professor",
    label: "Professor"
  },
  {
    id: "adm-camila",
    name: "Camila Gestão",
    email: "admin@campusflow.com",
    password: "admin123",
    role: "admin",
    profile: "Administrador",
    label: "ADM"
  }
];

const seedTickets = [
  {
    id: 1006,
    requester: "Mariana Sousa",
    profile: "Professor",
    userId: "prof-mariana",
    title: "Projetor sem imagem",
    category: "Equipamento",
    locationType: "Sala",
    location: "Sala 204",
    equipment: "Projetor P-204",
    priority: "Alta",
    description: "A aula começou e o projetor não exibe imagem mesmo com o cabo HDMI conectado.",
    status: "Aberto",
    createdAt: "2026-05-25T09:35:00.000Z",
    resolvedAt: null
  },
  {
    id: 1005,
    requester: "Pedro Henrique",
    profile: "Aluno",
    userId: "aluno-pedro",
    title: "Computador não liga",
    category: "Equipamento",
    locationType: "Laboratório",
    location: "Laboratório 03",
    equipment: "Computador LAB03-12",
    priority: "Alta",
    description: "O computador da bancada 12 não liga e impede a realização da atividade prática.",
    status: "Em atendimento",
    createdAt: "2026-05-24T13:20:00.000Z",
    resolvedAt: null
  },
  {
    id: 1004,
    requester: "Ana Beatriz",
    profile: "Professor",
    userId: "prof-ana",
    title: "Internet instável no laboratório",
    category: "TI",
    locationType: "Laboratório",
    location: "Laboratório 03",
    equipment: "Rede cabeada",
    priority: "Média",
    description: "A conexão cai durante as aulas práticas e prejudica o envio das atividades.",
    status: "Aberto",
    createdAt: "2026-05-24T08:10:00.000Z",
    resolvedAt: null
  },
  {
    id: 1003,
    requester: "Lucas Lima",
    profile: "Aluno",
    userId: "aluno-lucas",
    title: "Internet instável no laboratório",
    category: "TI",
    locationType: "Laboratório",
    location: "Laboratório 03",
    equipment: "Rede cabeada",
    priority: "Média",
    description: "Os computadores perdem conexão durante atividades práticas e atrasam a entrega dos exercícios.",
    status: "Resolvido",
    createdAt: "2026-05-23T09:10:00.000Z",
    resolvedAt: "2026-05-23T15:45:00.000Z"
  },
  {
    id: 1002,
    requester: "Renata Alves",
    profile: "Colaborador",
    userId: "colab-renata",
    title: "Ar-condicionado com vazamento",
    category: "Infraestrutura",
    locationType: "Setor administrativo",
    location: "Secretaria acadêmica",
    equipment: "Ar-condicionado AC-12",
    priority: "Baixa",
    description: "Há gotejamento próximo ao atendimento, mas o setor continua funcionando.",
    status: "Resolvido",
    createdAt: "2026-05-22T16:20:00.000Z",
    resolvedAt: "2026-05-23T08:45:00.000Z"
  },
  {
    id: 1001,
    requester: "Carlos Mendes",
    profile: "Colaborador",
    userId: "colab-carlos",
    title: "Lâmpada queimada em sala",
    category: "Infraestrutura",
    locationType: "Sala",
    location: "Sala 204",
    equipment: "Iluminação",
    priority: "Baixa",
    description: "Duas lâmpadas estão queimadas e a sala fica escura no período da noite.",
    status: "Resolvido",
    createdAt: "2026-05-21T18:15:00.000Z",
    resolvedAt: "2026-05-22T11:00:00.000Z"
  }
];

const requiredTicketFields = [
  "requester",
  "profile",
  "title",
  "category",
  "locationType",
  "location",
  "priority",
  "description"
];

const allowedStatuses = ["Aberto", "Em atendimento", "Resolvido"];
const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".md": "text/markdown; charset=utf-8"
};

const server = http.createServer(async (request, response) => {
  try {
    const url = new URL(request.url, `http://${request.headers.host}`);

    if (url.pathname.startsWith("/api/")) {
      await handleApi(request, response, url);
      return;
    }

    await serveStaticFile(response, url.pathname);
  } catch (error) {
    sendJson(response, 500, { message: "Erro interno do servidor.", detail: error.message });
  }
});

server.listen(PORT, "0.0.0.0", async () => {
  await ensureDataFile();
  console.log(`CampusFlow 360 rodando em http://localhost:${PORT}`);
});

async function handleApi(request, response, url) {
  if (request.method === "GET" && url.pathname === "/api/health") {
    sendJson(response, 200, { ok: true, storage: "data/tickets.json" });
    return;
  }

  if (request.method === "GET" && url.pathname === "/api/users/demo") {
    sendJson(response, 200, demoUsers.map(stripPassword));
    return;
  }

  if (request.method === "POST" && url.pathname === "/api/login") {
    const payload = await readJsonBody(request, response);

    if (!payload) {
      return;
    }

    const user = demoUsers.find((candidate) => {
      return candidate.email.toLowerCase() === clean(payload.email).toLowerCase() && candidate.password === String(payload.password || "");
    });

    if (!user) {
      sendJson(response, 401, { message: "E-mail ou senha inválidos." });
      return;
    }

    sendJson(response, 200, stripPassword(user));
    return;
  }

  if (request.method === "GET" && url.pathname === "/api/tickets") {
    sendJson(response, 200, await readTickets());
    return;
  }

  if (request.method === "GET" && url.pathname === "/api/analytics") {
    sendJson(response, 200, buildAnalytics(await readTickets()));
    return;
  }

  if (request.method === "POST" && url.pathname === "/api/tickets") {
    const payload = await readJsonBody(request, response);

    if (!payload) {
      return;
    }

    const validationMessage = validateTicketPayload(payload);

    if (validationMessage) {
      sendJson(response, 400, { message: validationMessage });
      return;
    }

    const tickets = await readTickets();
    const nextTicket = {
      id: getNextId(tickets),
      requester: clean(payload.requester),
      profile: payload.profile,
      userId: clean(payload.userId) || null,
      title: clean(payload.title),
      category: payload.category,
      locationType: payload.locationType,
      location: clean(payload.location),
      equipment: clean(payload.equipment) || "Não informado",
      priority: payload.priority,
      description: clean(payload.description),
      status: "Aberto",
      createdAt: new Date().toISOString(),
      resolvedAt: null
    };

    await writeTickets([nextTicket, ...tickets]);
    sendJson(response, 201, nextTicket);
    return;
  }

  const statusMatch = url.pathname.match(/^\/api\/tickets\/(\d+)\/status$/);
  if (request.method === "PATCH" && statusMatch) {
    const ticketId = Number(statusMatch[1]);
    const payload = await readJsonBody(request, response);

    if (!payload) {
      return;
    }

    if (!allowedStatuses.includes(payload.status)) {
      sendJson(response, 400, { message: "Status inválido." });
      return;
    }

    const tickets = await readTickets();
    const ticketExists = tickets.some((ticket) => ticket.id === ticketId);

    if (!ticketExists) {
      sendJson(response, 404, { message: "Chamado não encontrado." });
      return;
    }

    const updatedTickets = tickets.map((ticket) => {
      if (ticket.id !== ticketId) {
        return ticket;
      }

      return {
        ...ticket,
        status: payload.status,
        resolvedAt: payload.status === "Resolvido" ? ticket.resolvedAt || new Date().toISOString() : null
      };
    });

    await writeTickets(updatedTickets);
    sendJson(response, 200, updatedTickets.find((ticket) => ticket.id === ticketId));
    return;
  }

  if (request.method === "POST" && url.pathname === "/api/tickets/reset") {
    await writeTickets(seedTickets);
    sendJson(response, 200, seedTickets);
    return;
  }

  if (request.method === "DELETE" && url.pathname === "/api/tickets") {
    await writeTickets([]);
    sendJson(response, 200, []);
    return;
  }

  sendJson(response, 404, { message: "Rota não encontrada." });
}

function buildAnalytics(tickets) {
  const now = new Date();
  const resolvedTickets = tickets.filter((ticket) => ticket.status === "Resolvido" && ticket.resolvedAt);
  const activeTickets = tickets.filter((ticket) => ticket.status !== "Resolvido");
  const resolutionHours = resolvedTickets.map((ticket) => diffHours(ticket.createdAt, ticket.resolvedAt));
  const avgResolutionHours = resolutionHours.length
    ? Number((resolutionHours.reduce((total, hours) => total + hours, 0) / resolutionHours.length).toFixed(1))
    : 0;
  const overdueTickets = activeTickets.filter((ticket) => isOverdue(ticket, now));
  const equipmentIssues = activeTickets
    .filter((ticket) => ticket.equipment && ticket.equipment !== "Não informado")
    .map((ticket) => ({
      id: ticket.id,
      equipment: ticket.equipment,
      location: ticket.location,
      priority: ticket.priority,
      ageHours: Number(diffHours(ticket.createdAt, now).toFixed(1))
    }))
    .sort((a, b) => b.ageHours - a.ageHours);
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const recentTickets = tickets.filter((ticket) => new Date(ticket.createdAt) >= sevenDaysAgo);
  const forecastNext7Days = recentTickets.length > 0 ? Math.max(1, Math.round(recentTickets.length)) : Math.ceil(tickets.length / 2);

  const metrics = {
    total: tickets.length,
    open: countByValue(tickets, "status", "Aberto"),
    progress: countByValue(tickets, "status", "Em atendimento"),
    resolved: countByValue(tickets, "status", "Resolvido"),
    highPriority: countByValue(tickets, "priority", "Alta"),
    overdue: overdueTickets.length,
    defectiveEquipment: equipmentIssues.length,
    avgResolutionHours,
    forecastNext7Days
  };
  const topCategory = topGroup(tickets, "category");
  const topLocation = topGroup(tickets, "location");

  return {
    generatedAt: now.toISOString(),
    slaRules: SLA_HOURS,
    metrics,
    topCategory,
    topLocation,
    distributions: {
      byStatus: allowedStatuses.map((status) => ({ label: status, count: countByValue(tickets, "status", status) })),
      byPriority: ["Alta", "Média", "Baixa"].map((priority) => ({ label: priority, count: countByValue(tickets, "priority", priority) })),
      byCategory: topGroups(tickets, (ticket) => ticket.category, 6),
      byLocation: topGroups(tickets, (ticket) => ticket.location, 6)
    },
    reportSummary: buildReportSummary(metrics, topCategory, topLocation),
    recurringProblems: topGroups(tickets, (ticket) => `${ticket.category} em ${ticket.location}`, 4),
    equipmentIssues,
    overdueTickets: overdueTickets.map((ticket) => ({
      id: ticket.id,
      title: ticket.title,
      priority: ticket.priority,
      ageHours: Number(diffHours(ticket.createdAt, now).toFixed(1)),
      slaHours: SLA_HOURS[ticket.priority] || 24
    }))
  };
}

async function serveStaticFile(response, pathname) {
  const safePathname = pathname === "/" ? "/index.html" : decodeURIComponent(pathname);
  const requestedPath = path.resolve(PUBLIC_DIR, `.${safePathname}`);

  if (requestedPath !== PUBLIC_DIR && !requestedPath.startsWith(`${PUBLIC_DIR}${path.sep}`)) {
    sendJson(response, 403, { message: "Acesso negado." });
    return;
  }

  try {
    const content = await fs.readFile(requestedPath);
    const extension = path.extname(requestedPath);
    response.writeHead(200, {
      "Content-Type": mimeTypes[extension] || "application/octet-stream"
    });
    response.end(content);
  } catch {
    sendJson(response, 404, { message: "Arquivo não encontrado." });
  }
}

async function readJsonBody(request, response) {
  const chunks = [];
  let size = 0;

  for await (const chunk of request) {
    size += chunk.length;
    if (size > 1_000_000) {
      sendJson(response, 413, { message: "Corpo da requisição muito grande." });
      return null;
    }
    chunks.push(chunk);
  }

  if (chunks.length === 0) {
    return {};
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf-8"));
  } catch {
    sendJson(response, 400, { message: "JSON inválido." });
    return null;
  }
}

async function ensureDataFile() {
  await fs.mkdir(DATA_DIR, { recursive: true });

  try {
    await fs.access(DATA_FILE);
  } catch {
    await writeTickets(seedTickets);
  }
}

async function readTickets() {
  await ensureDataFile();
  const content = await fs.readFile(DATA_FILE, "utf-8");
  const tickets = JSON.parse(content);
  return Array.isArray(tickets) ? tickets : [];
}

async function writeTickets(tickets) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(DATA_FILE, `${JSON.stringify(tickets, null, 2)}\n`, "utf-8");
}

function validateTicketPayload(payload) {
  const missingField = requiredTicketFields.find((field) => !clean(payload[field]));

  if (missingField) {
    return `Campo obrigatório ausente: ${missingField}.`;
  }

  return "";
}

function stripPassword(user) {
  const { password, ...safeUser } = user;
  return safeUser;
}

function buildReportSummary(metrics, topCategory, topLocation) {
  if (metrics.total === 0) {
    return "Ainda não existem chamados cadastrados para gerar relatório gerencial.";
  }

  return `Relatório gerencial: existem ${metrics.total} chamados registrados, sendo ${metrics.open} abertos, ${metrics.progress} em atendimento e ${metrics.resolved} resolvidos. A categoria mais recorrente é ${topCategory.label}, o local mais impactado é ${topLocation.label}, o tempo médio de resolução é ${metrics.avgResolutionHours}h e a previsão simples indica ${metrics.forecastNext7Days} demanda(s) para os próximos 7 dias.`;
}

function getNextId(tickets) {
  return tickets.length ? Math.max(...tickets.map((ticket) => ticket.id)) + 1 : 1001;
}

function countByValue(items, field, value) {
  return items.filter((item) => item[field] === value).length;
}

function topGroup(items, field) {
  return topGroups(items, (item) => item[field], 1)[0] || { label: "Sem dados", count: 0 };
}

function topGroups(items, getKey, limit) {
  const counts = new Map();

  items.forEach((item) => {
    const key = clean(getKey(item)) || "Não informado";
    counts.set(key, (counts.get(key) || 0) + 1);
  });

  return [...counts.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    .slice(0, limit);
}

function isOverdue(ticket, now = new Date()) {
  const slaHours = SLA_HOURS[ticket.priority] || 24;
  return ticket.status !== "Resolvido" && diffHours(ticket.createdAt, now) > slaHours;
}

function diffHours(start, end) {
  return (new Date(end).getTime() - new Date(start).getTime()) / 36e5;
}

function clean(value) {
  return String(value || "").trim();
}

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8"
  });
  response.end(JSON.stringify(payload));
}

