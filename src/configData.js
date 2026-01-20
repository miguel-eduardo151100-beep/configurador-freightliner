// src/configData.js
export const ROUTES = [
  { id: "city", label: "Ciudad" },
  { id: "highway", label: "Carretera" },
  { id: "mixed", label: "Mixto (ciudad + carretera)" },
];

export const CARGO_TYPES = [
  { id: "light", label: "Ligera / volumétrica" },
  { id: "dense", label: "Densa / pesada" },
  { id: "fragile", label: "Frágil / delicada" },
];

export const PRIORITIES = [
  { id: "legal", label: "Cumplimiento / evitar multas" },
  { id: "fuel", label: "Ahorro de combustible" },
  { id: "uptime", label: "Disponibilidad / menos paros" },
  { id: "security", label: "Seguridad / antirrobo" },
  { id: "operator", label: "Confort del operador" },
];

export const MODELS = [
  {
    id: "ft-360",
    name: "Freightliner 360",
    tier: "Ligero / reparto",
    engineHint: "147 HP (config típica)",
    drivetrainHint: "4x2",
    idealPayloadTons: [0, 8],
    base: 46,
  },
  {
    id: "m2-106",
    name: "M2 106",
    tier: "Medio (versátil)",
    engineHint: "220–260 HP (según configuración)",
    drivetrainHint: "4x2",
    idealPayloadTons: [7, 18],
    base: 56,
  },
  {
    id: "m2-112",
    name: "M2 112",
    tier: "Medio (más robusto)",
    engineHint: "260–300 HP (según configuración)",
    drivetrainHint: "6x4 opcional",
    idealPayloadTons: [14, 24],
    base: 60,
  },
  {
    id: "cascadia",
    name: "Cascadia",
    tier: "Pesado / carretera",
    engineHint: "350–450 HP (según configuración)",
    drivetrainHint: "6x4",
    idealPayloadTons: [20, 40],
    base: 64,
  },
];

export function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

function includesPriority(ctx, id) {
  return Array.isArray(ctx.priorities) && ctx.priorities.includes(id);
}

export function scoreModel(model, ctx) {
  const p = ctx.payloadTons ?? 0;
  const [lo, hi] = model.idealPayloadTons;

  // Score base
  let s = model.base;

  // Fit por toneladas (principal)
  // Mejor cuando estás dentro del rango, penaliza si te sales
  if (p < lo) s -= (lo - p) * 2.2;
  else if (p > hi) s -= (p - hi) * 4.2;
  else s += 22 - Math.abs((lo + hi) / 2 - p) * 1.2;

  // Ruta
  if (ctx.route === "city") {
    if (model.id === "ft-360") s += 10;
    if (model.id === "cascadia") s -= 10;
  }
  if (ctx.route === "highway") {
    if (model.id === "cascadia") s += 12;
    if (model.id === "ft-360") s -= 12;
  }
  if (ctx.route === "mixed") {
    if (model.id === "m2-106" || model.id === "m2-112") s += 8;
  }

  // Tipo de carga
  if (ctx.cargoType === "dense") {
    if (model.id === "ft-360") s -= 10;
    if (model.id === "m2-112" || model.id === "cascadia") s += 6;
  }
  if (ctx.cargoType === "fragile") {
    // “suaviza” recomendación hacia versátiles
    if (model.id === "m2-106") s += 6;
    if (model.id === "cascadia") s -= 2;
  }

  // Condiciones (toggles)
  if (ctx.longDistance) {
    if (model.id === "cascadia") s += 10;
    if (model.id === "ft-360") s -= 10;
  }
  if (ctx.hills) {
    if (model.id === "m2-112" || model.id === "cascadia") s += 8;
    if (model.id === "ft-360") s -= 6;
  }
  if (ctx.operatorSleeps) {
    if (model.id === "cascadia") s += 7;
    if (model.id === "m2-112") s += 4;
  }
  if (ctx.theftRisk) {
    if (model.id === "cascadia" || model.id === "m2-112") s += 5;
  }

  // Prioridades (pesos comerciales)
  if (includesPriority(ctx, "fuel")) {
    if (model.id === "ft-360" || model.id === "m2-106") s += 6;
    if (model.id === "cascadia") s -= 2;
  }
  if (includesPriority(ctx, "uptime")) {
    if (model.id === "m2-106" || model.id === "m2-112") s += 6;
    if (model.id === "ft-360") s += 2;
  }
  if (includesPriority(ctx, "legal")) {
    s += 2; // todos ganan poquito por “cumplimiento” como narrativa
  }
  if (includesPriority(ctx, "security")) {
    if (model.id === "cascadia" || model.id === "m2-112") s += 5;
  }
  if (includesPriority(ctx, "operator")) {
    if (model.id === "cascadia" || model.id === "m2-112") s += 5;
  }

  // Flota: si flota grande, prioriza confiabilidad / uptime
  if ((ctx.fleetSize ?? 1) >= 10) {
    if (model.id === "m2-106" || model.id === "m2-112") s += 3;
  }

  return Math.round(clamp(s, 0, 100));
}

export function buildRecommendations(ctx, bestModel) {
  const p = ctx.payloadTons ?? 0;
  const [lo, hi] = bestModel.idealPayloadTons;

  // Drivetrain recomendado (simple)
  let drivetrain = "4x2";
  if (ctx.hills || ctx.longDistance || p > hi - 2) drivetrain = "6x4";
  if (bestModel.id === "ft-360") drivetrain = "4x2";

  // Razones rápidas
  const reasons = [];
  reasons.push(`Rango ideal: ${lo}–${hi} t (tu caso: ${p} t).`);
  if (ctx.route === "highway") reasons.push("La ruta favorece tren motriz y relación para carretera.");
  if (ctx.hills) reasons.push("Con pendientes conviene más torque y estabilidad.");
  if (ctx.theftRisk) reasons.push("En zonas calientes: prioriza telemática + protección + protocolos.");

  // Opciones sugeridas (como “paquete”)
  const topOptions = [];
  if (ctx.longDistance) topOptions.push({ title: "Paquete ruta larga", why: "Tanques mayores, frenos y setup para kilómetros constantes." });
  if (ctx.hills) topOptions.push({ title: "Paquete montaña", why: "Mejor rendimiento en subida + control de frenado." });
  if (ctx.operatorSleeps) topOptions.push({ title: "Paquete confort operador", why: "Ergonomía y fatiga baja = operación más estable." });
  if (ctx.theftRisk) topOptions.push({ title: "Paquete antirrobo", why: "GPS/telemática, inmovilizador, seguros y protocolo." });

  // EFL (texto comercial)
  const efl = {
    recommended: (bestModel.id === "cascadia" || bestModel.id === "m2-112") && (ctx.longDistance || ctx.hills || ctx.theftRisk),
    reasons: ctx.theftRisk
      ? ["Riesgo de robo: EFL eleva control y trazabilidad.", "Mejora respuesta y reduce exposición operativa."]
      : ["Con la info actual, no es prioridad #1."],
  };

  return { drivetrain, reasons, topOptions, efl };
}

export function loadTrafficLight(bestModel, payloadTons) {
  if (!bestModel) return { dot: "⚪️", title: "Sin modelo", msg: "Completa datos para calcular." };
  const p = payloadTons ?? 0;
  const [lo, hi] = bestModel.idealPayloadTons;

  if (p <= lo) return { dot: "🟢", title: "Sobrado", msg: "Vas sobrado para esta carga." };
  if (p > lo && p <= hi - 0.7) return { dot: "🟢", title: "Descansado", msg: "Operación cómoda (descansado)." };
  if (p > hi - 0.7 && p <= hi) return { dot: "🟡", title: "Justo", msg: "Vas justo: si crece la carga, sube un nivel." };
  return { dot: "🔴", title: "Excedido", msg: "Excedido para este rango: alta probabilidad de operar forzado / riesgo." };
}
