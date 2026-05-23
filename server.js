const http = require("node:http");
const fs = require("node:fs/promises");
const path = require("node:path");

const PORT = Number(process.env.PORT || 3000);
const PUBLIC_DIR = __dirname;
const DATA_DIR = path.join(__dirname, "data");
const DATA_FILE = path.join(DATA_DIR, "tickets.json");

const seedTickets = [
  {
    id: 1003,
    requester: "Mariana Sousa",
    profile: "Professor",
    title: "Projetor sem imagem",
    category: "Equipamento",
    locationType: "Sala",
    location: "Sala 204",
    equipment: "Projetor P-204",
    priority: "Alta",
    description: "A aula comecou e o projetor nao exibe imagem mesmo com o cabo HDMI conectado.",
    status: "Aberto",
    createdAt: "2026-05-23T10:35:00.000Z",
    resolvedAt: null
  },
  {
    id: 1002,
    requester: "Lucas Lima",
    profile: "Aluno",
    title: "Internet instavel no laboratorio",
    category: "TI",
    locationType: "Laboratório",
    location: "Laboratório 03",
    equipment: "Rede cabeada",
    priority: "Média",
    description: "Os computadores perdem conexao durante atividades praticas e atrasam a entrega dos exercicios.",
    status: "Em atendimento",
    createdAt: "2026-05-23T09:10:00.000Z",
    resolvedAt: null
  },
  {
    id: 1001,
    requester: "Renata Alves",
    profile: "Colaborador",
    title: "Ar-condicionado com vazamento",
    category: "Infraestrutura",
    locationType: "Setor administrativo",
    location: "Secretaria academica",
    equipment: "Ar-condicionado AC-12",
    priority: "Baixa",
    description: "Ha gotejamento proximo ao atendimento, mas o setor continua funcionando.",
    status: "Resolvido",
    createdAt: "2026-05-22T16:20:00.000Z",
    resolvedAt: "2026-05-23T08:45:00.000Z"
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

server.listen(PORT, async () => {
  await ensureDataFile();
  console.log(`CampusFlow 360 rodando em http://localhost:${PORT}`);
});

async function handleApi(request, response, url) {
  if (request.method === "GET" && url.pathname === "/api/health") {
    sendJson(response, 200, { ok: true, storage: "data/tickets.json" });
    return;
  }

  if (request.method === "GET" && url.pathname === "/api/tickets") {
    sendJson(response, 200, await readTickets());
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

function getNextId(tickets) {
  return tickets.length ? Math.max(...tickets.map((ticket) => ticket.id)) + 1 : 1001;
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
