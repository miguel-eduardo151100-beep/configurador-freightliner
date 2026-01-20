// src/App.jsx
import React, { useMemo, useState } from "react";
import {
  MODELS,
  ROUTES,
  CARGO_TYPES,
  PRIORITIES,
  clamp,
  scoreModel,
  buildRecommendations,
  loadTrafficLight,
} from "./configData.js";

const WHATS_NUMBER_MX = "525584309242"; // 52 + 5584309242

function Tag({ children }) {
  return (
    <span
      style={{
        border: "1px solid #ddd",
        padding: "6px 10px",
        borderRadius: 999,
        fontSize: 12,
        background: "white",
      }}
    >
      {children}
    </span>
  );
}

function ToggleRow({ label, checked, onChange }) {
  return (
    <label
      style={{
        display: "flex",
        justifyContent: "space-between",
        gap: 12,
        alignItems: "center",
        border: "1px solid #ddd",
        padding: 10,
        borderRadius: 14,
        cursor: "pointer",
        background: "white",
      }}
    >
      <span style={{ fontWeight: 600, fontSize: 14 }}>{label}</span>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

function Button({ children, onClick, kind = "primary" }) {
  const styles =
    kind === "primary"
      ? { background: "#111", color: "white", border: "1px solid #111" }
      : kind === "ghost"
      ? { background: "white", color: "#111", border: "1px solid #ddd" }
      : { background: "#16a34a", color: "white", border: "1px solid #16a34a" };

  return (
    <button
      onClick={onClick}
      style={{
        padding: "10px 12px",
        borderRadius: 12,
        fontWeight: 700,
        fontSize: 13,
        cursor: "pointer",
        ...styles,
      }}
    >
      {children}
    </button>
  );
}

function kvLine(label, value) {
  return `${label}: ${value}`;
}

export default function App() {
  // Datos cliente (punto 4)
  const [clientName, setClientName] = useState("");
  const [clientCompany, setClientCompany] = useState("");
  const [clientCity, setClientCity] = useState("");

  // Inputs base
  const [payloadTons, setPayloadTons] = useState("10");
  const [route, setRoute] = useState("mixed");
  const [cargoType, setCargoType] = useState("dense");
  const [fleetSize, setFleetSize] = useState("1");
  const [longDistance, setLongDistance] = useState(true);
  const [hills, setHills] = useState(false);
  const [operatorSleeps, setOperatorSleeps] = useState(false);
  const [theftRisk, setTheftRisk] = useState(false);

  const [priorityState, setPriorityState] = useState({
    legal: true,
    fuel: true,
    uptime: true,
    security: false,
    operator: false,
  });

  const priorities = useMemo(
    () => Object.entries(priorityState).filter(([, v]) => v).map(([k]) => k),
    [priorityState]
  );

  const ctx = useMemo(
    () => ({
      payloadTons: clamp(Number(payloadTons || 0), 0, 40),
      route,
      cargoType,
      fleetSize: clamp(Number(fleetSize || 1), 1, 999),
      longDistance,
      hills,
      operatorSleeps,
      theftRisk,
      priorities,
    }),
    [payloadTons, route, cargoType, fleetSize, longDistance, hills, operatorSleeps, theftRisk, priorities]
  );

  const ranked = useMemo(
    () => MODELS.map((m) => ({ m, score: scoreModel(m, ctx) })).sort((a, b) => b.score - a.score),
    [ctx]
  );

  const best = ranked[0]?.m || null;
  const bestScore = ranked[0]?.score ?? 0;
  const top3 = ranked.slice(0, 3);

  const rec = useMemo(() => (best ? buildRecommendations(ctx, best) : null), [ctx, best]);

  const confidence = useMemo(() => {
    const s1 = ranked[0]?.score ?? 0;
    const s2 = ranked[1]?.score ?? 0;
    const gap = s1 - s2;
    return clamp(55 + gap * 2, 20, 95);
  }, [ranked]);

  const loadStatus = useMemo(() => loadTrafficLight(best, ctx.payloadTons), [best, ctx.payloadTons]);

  const togglePriority = (id) => setPriorityState((p) => ({ ...p, [id]: !p[id] }));

  // (1) Generar cotización
  const quoteText = useMemo(() => {
    if (!best || !rec) return "";

    const routeLabel = ROUTES.find((r) => r.id === ctx.route)?.label ?? ctx.route;
    const cargoLabel = CARGO_TYPES.find((c) => c.id === ctx.cargoType)?.label ?? ctx.cargoType;

    const clientHeader = [
      clientName?.trim() ? `Cliente: ${clientName.trim()}` : null,
      clientCompany?.trim() ? `Empresa: ${clientCompany.trim()}` : null,
      clientCity?.trim() ? `Ciudad: ${clientCity.trim()}` : null,
    ]
      .filter(Boolean)
      .join("\n");

    const top3Lines = top3
      .map((x, i) => `#${i + 1} ${x.m.name} — score ${x.score}`)
      .join("\n");

    const toggles = [
      ctx.longDistance ? "Ruta larga" : null,
      ctx.hills ? "Pendientes/montaña" : null,
      ctx.operatorSleeps ? "Operador duerme en unidad" : null,
      ctx.theftRisk ? "Riesgo robo/zona caliente" : null,
    ]
      .filter(Boolean)
      .join(" • ");

    const prioritiesLabel = priorities
      .map((id) => PRIORITIES.find((p) => p.id === id)?.label || id)
      .join(" • ");

    const lines = [];

    lines.push("🚚 COTIZACIÓN / RECOMENDACIÓN FREIGHTLINER");
    lines.push("—");
    if (clientHeader) {
      lines.push(clientHeader);
      lines.push("—");
    }

    lines.push("📌 Datos del caso");
    lines.push(kvLine("Carga (t)", ctx.payloadTons));
    lines.push(kvLine("Ruta", routeLabel));
    lines.push(kvLine("Tipo de carga", cargoLabel));
    lines.push(kvLine("Flota", ctx.fleetSize));
    if (toggles) lines.push(kvLine("Condiciones", toggles));
    if (prioritiesLabel) lines.push(kvLine("Prioridades", prioritiesLabel));

    lines.push("—");
    lines.push("✅ Mejor opción sugerida");
    lines.push(`${best.name}`);
    lines.push(`• ${best.tier}${best.engineHint ? ` • Motor: ${best.engineHint}` : ""}${rec.drivetrain ? ` • Tracción: ${rec.drivetrain}` : ""}`);
    lines.push(`• Confianza estimada: ${confidence}% (score ${bestScore})`);
    lines.push(`• Semáforo: ${loadStatus.dot} ${loadStatus.title} — ${loadStatus.msg}`);

    lines.push("—");
    lines.push("🧠 ¿Por qué esta opción?");
    rec.reasons.slice(0, 3).forEach((r) => lines.push(`• ${r}`));

    if (rec.topOptions?.length) {
      lines.push("—");
      lines.push("🧰 Paquetes sugeridos");
      rec.topOptions.slice(0, 4).forEach((o) => lines.push(`• ${o.title}: ${o.why}`));
    }

    lines.push("—");
    lines.push("🔒 Enlace Freightliner (EFL)");
    lines.push(rec.efl.recommended ? "Recomendado ✅" : "Opcional ⚪️");
    rec.efl.reasons.slice(0, 2).forEach((x) => lines.push(`• ${x}`));

    lines.push("—");
    lines.push("🏁 Top 3 opciones (comparativo)");
    lines.push(top3Lines);

    lines.push("—");
    lines.push("📲 Para seguimiento / disponibilidad, respondemos por WhatsApp.");

    return lines.join("\n");
  }, [
    best,
    rec,
    confidence,
    bestScore,
    loadStatus,
    top3,
    ctx.route,
    ctx.cargoType,
    ctx.payloadTons,
    ctx.fleetSize,
    ctx.longDistance,
    ctx.hills,
    ctx.operatorSleeps,
    ctx.theftRisk,
    priorities,
    clientName,
    clientCompany,
    clientCity,
  ]);

  function handleCopy() {
    if (!quoteText) return;
    navigator.clipboard.writeText(quoteText).catch(() => {});
  }

  function handleWhatsApp() {
    if (!quoteText) return;
    const url = `https://wa.me/${WHATS_NUMBER_MX}?text=${encodeURIComponent(quoteText)}`;
    window.open(url, "_blank");
  }

  // (3) Imprimir / PDF
  function handlePrint() {
    window.print();
  }

  return (
    <div style={{ minHeight: "100vh", padding: 20, fontFamily: "system-ui, -apple-system, Segoe UI, Roboto", background: "#fff" }}>
      {/* Estilos de impresión */}
      <style>{`
        @media print {
          .no-print { display: none !important; }
          .print-card { border: none !important; }
          body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        }
      `}</style>

      <div style={{ maxWidth: 1120, margin: "0 auto" }}>
        {/* Header */}
        <div className="no-print" style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <Tag>Ventas</Tag>
              <Tag>Configurador</Tag>
              <Tag>Freightliner</Tag>
            </div>
            <h1 style={{ margin: "12px 0 4px", fontSize: 26 }}>Configurador Freightliner</h1>
            <div style={{ color: "#555", fontSize: 14 }}>Llena datos del cliente y obtén modelo + configuración + EFL.</div>
          </div>

          <div style={{ display: "flex", gap: 10, alignItems: "flex-end", flexWrap: "wrap" }}>
            <Button kind="ghost" onClick={handleCopy}>Copiar cotización</Button>
            <Button kind="whatsapp" onClick={handleWhatsApp}>Enviar WhatsApp</Button>
            <Button kind="primary" onClick={handlePrint}>Imprimir / PDF</Button>
          </div>
        </div>

        {/* Layout */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1.25fr", gap: 14, marginTop: 16 }}>
          {/* Left: inputs */}
          <div className="print-card" style={{ border: "1px solid #ddd", borderRadius: 16, padding: 14 }}>
            <div style={{ fontWeight: 800, marginBottom: 10 }}>Datos del cliente</div>

            {/* (4) Datos cliente */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700 }}>Nombre</div>
                <input
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder="Ej: Juan Pérez"
                  style={{ width: "100%", padding: 10, borderRadius: 12, border: "1px solid #ddd", marginTop: 6 }}
                />
              </div>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700 }}>Empresa</div>
                <input
                  value={clientCompany}
                  onChange={(e) => setClientCompany(e.target.value)}
                  placeholder="Ej: Transportes XYZ"
                  style={{ width: "100%", padding: 10, borderRadius: 12, border: "1px solid #ddd", marginTop: 6 }}
                />
              </div>
            </div>

            <div style={{ marginTop: 10 }}>
              <div style={{ fontSize: 13, fontWeight: 700 }}>Ciudad</div>
              <input
                value={clientCity}
                onChange={(e) => setClientCity(e.target.value)}
                placeholder="Ej: CDMX"
                style={{ width: "100%", padding: 10, borderRadius: 12, border: "1px solid #ddd", marginTop: 6 }}
              />
            </div>

            <div style={{ height: 12 }} />

            <div style={{ fontWeight: 800, marginBottom: 10 }}>Datos operativos</div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700 }}>Carga real (toneladas)</div>
                <input
                  value={payloadTons}
                  onChange={(e) => setPayloadTons(e.target.value)}
                  type="number"
                  step="0.5"
                  min="0"
                  max="40"
                  style={{ width: "100%", padding: 10, borderRadius: 12, border: "1px solid #ddd", marginTop: 6 }}
                />
              </div>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700 }}>Tamaño de flota</div>
                <input
                  value={fleetSize}
                  onChange={(e) => setFleetSize(e.target.value)}
                  type="number"
                  step="1"
                  min="1"
                  style={{ width: "100%", padding: 10, borderRadius: 12, border: "1px solid #ddd", marginTop: 6 }}
                />
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginTop: 10 }}>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700 }}>Ruta</div>
                <select
                  value={route}
                  onChange={(e) => setRoute(e.target.value)}
                  style={{ width: "100%", padding: 10, borderRadius: 12, border: "1px solid #ddd", marginTop: 6 }}
                >
                  {ROUTES.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700 }}>Tipo de carga</div>
                <select
                  value={cargoType}
                  onChange={(e) => setCargoType(e.target.value)}
                  style={{ width: "100%", padding: 10, borderRadius: 12, border: "1px solid #ddd", marginTop: 6 }}
                >
                  {CARGO_TYPES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div style={{ marginTop: 12, display: "grid", gap: 8 }}>
              <ToggleRow label="Ruta larga" checked={longDistance} onChange={setLongDistance} />
              <ToggleRow label="Pendientes / montaña" checked={hills} onChange={setHills} />
              <ToggleRow label="Operador duerme en la unidad" checked={operatorSleeps} onChange={setOperatorSleeps} />
              <ToggleRow label="Riesgo de robo / zonas calientes" checked={theftRisk} onChange={setTheftRisk} />
            </div>

            <div style={{ marginTop: 14, fontWeight: 800 }}>Prioridades</div>
            <div style={{ marginTop: 8, display: "grid", gap: 8 }}>
              {PRIORITIES.map((p) => (
                <label
                  key={p.id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    gap: 12,
                    alignItems: "center",
                    border: "1px solid #ddd",
                    padding: 10,
                    borderRadius: 14,
                    background: "white",
                  }}
                >
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 700 }}>{p.label}</div>
                    <div style={{ fontSize: 12, color: "#666" }}>Actívalo si el cliente lo menciona como dolor.</div>
                  </div>
                  <input type="checkbox" checked={!!priorityState[p.id]} onChange={() => togglePriority(p.id)} />
                </label>
              ))}
            </div>
          </div>

          {/* Right: results */}
          <div className="print-card" style={{ border: "1px solid #ddd", borderRadius: 16, padding: 14 }}>
            <div style={{ color: "#555", fontSize: 13 }}>Mejor opción sugerida</div>
            <div style={{ fontSize: 22, fontWeight: 900, marginTop: 6 }}>{best?.name || "—"}</div>
            <div style={{ color: "#444", marginTop: 6, fontSize: 14 }}>
              {best?.tier ? `• ${best.tier}` : ""}
              {best?.engineHint ? ` • Motor: ${best.engineHint}` : ""}
              {rec?.drivetrain ? ` • Tracción: ${rec.drivetrain}` : best?.drivetrainHint ? ` • Tracción: ${best.drivetrainHint}` : ""}
            </div>

            <div style={{ marginTop: 16, display: "flex", justifyContent: "space-between", fontSize: 12, color: "#555" }}>
              <span>Confianza</span>
              <span style={{ fontWeight: 800 }}>{confidence}%</span>
            </div>
            <div style={{ height: 8, background: "#eee", borderRadius: 999, overflow: "hidden", marginTop: 6 }}>
              <div style={{ height: "100%", width: `${confidence}%`, background: "#111" }} />
            </div>
            <div style={{ marginTop: 8, fontSize: 12, color: "#666" }}>
              Score: <b>{Math.round(bestScore)}</b>
            </div>

            {/* Semáforo */}
            <div style={{ marginTop: 12, border: "1px solid #ddd", borderRadius: 14, padding: 12 }}>
              <div style={{ fontWeight: 900 }}>Semáforo de carga</div>
              <div style={{ marginTop: 6, fontSize: 14 }}>
                <b>{loadStatus.dot}</b> {loadStatus.msg}
              </div>
            </div>

            {/* (5) Top 3 */}
            <div style={{ marginTop: 14, borderTop: "1px solid #eee", paddingTop: 12 }}>
              <div style={{ fontWeight: 900 }}>Top 3 (comparativo rápido)</div>
              <div style={{ marginTop: 10, display: "grid", gap: 10 }}>
                {top3.map((x, idx) => (
                  <div
                    key={x.m.id}
                    style={{
                      border: "1px solid #ddd",
                      borderRadius: 14,
                      padding: 12,
                      display: "flex",
                      justifyContent: "space-between",
                      gap: 12,
                      background: idx === 0 ? "#fafafa" : "white",
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 900 }}>{`#${idx + 1} • ${x.m.name}`}</div>
                      <div style={{ color: "#666", fontSize: 12, marginTop: 4 }}>
                        Ideal: {x.m.idealPayloadTons[0]}–{x.m.idealPayloadTons[1]} t • {x.m.tier}
                      </div>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <div style={{ fontWeight: 900, fontSize: 18 }}>{x.score}</div>
                      <div style={{ fontSize: 12, color: "#666" }}>score</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* (1) Cotización lista */}
            <div className="no-print" style={{ marginTop: 14, borderTop: "1px solid #eee", paddingTop: 12 }}>
              <div style={{ fontWeight: 900 }}>Cotización (texto listo)</div>
              <textarea
                value={quoteText}
                readOnly
                style={{
                  marginTop: 8,
                  width: "100%",
                  height: 220,
                  padding: 12,
                  borderRadius: 14,
                  border: "1px solid #ddd",
                  fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
                  fontSize: 12,
                  lineHeight: 1.35,
                }}
              />
              <div style={{ display: "flex", gap: 10, marginTop: 10, flexWrap: "wrap" }}>
                <Button kind="ghost" onClick={handleCopy}>Copiar</Button>
                <Button kind="whatsapp" onClick={handleWhatsApp}>WhatsApp</Button>
                <Button kind="primary" onClick={handlePrint}>Imprimir / PDF</Button>
              </div>
            </div>

            {/* Nota para impresión */}
            <div style={{ marginTop: 14, fontSize: 12, color: "#666" }}>
              Tip: para PDF, usa <b>Imprimir</b> y elige “Guardar como PDF”.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
