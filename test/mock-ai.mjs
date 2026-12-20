// Local stand-in for Gemini and Groq. Used only to test the read route's
// schema check, retry and fallback without real API keys.
// Mode is read from /tmp/mks-mock-mode.txt on every request.
import http from "node:http";
import fs from "node:fs";

const PORT = 4010;
const MODE_FILE = "/tmp/mks-mock-mode.txt";
const LOG_FILE = "/tmp/mks-mock.log";

const highBill = {
  bill_month: "January 2026",
  meter_no: "14-2287-9031",
  units: 320,
  previous_reading: 29146,
  current_reading: 29466,
  slab_rate: 32.5,
  energy_charge: 12240,
  fpa: 0,
  fc_surcharge: 450,
  gst_amount: 2203,
  arrears: 0,
  total_payable: 15143,
  line_items: [
    { label: "Energy Charge", amount: 12240 },
    { label: "FC Surcharge", amount: 450 },
    { label: "General Sales Tax", amount: 2203 },
    { label: "Meter Rent", amount: 250 },
  ],
  confidence: "high",
};
const lowBill = { ...highBill, confidence: "low" };
const correctBill = {
  bill_month: "December 2025",
  meter_no: "09-5510-4472",
  units: 250,
  previous_reading: 11800,
  current_reading: 12050,
  slab_rate: 30,
  energy_charge: 7500,
  fpa: 0,
  fc_surcharge: 400,
  gst_amount: 1350,
  arrears: 0,
  total_payable: 9450,
  line_items: [
    { label: "Energy Charge", amount: 7500 },
    { label: "FC Surcharge", amount: 400 },
    { label: "General Sales Tax", amount: 1350 },
    { label: "Meter Rent", amount: 200 },
  ],
  confidence: "high",
};
const invalidJson = JSON.stringify({ bill_month: "January 2026" });

function mode() {
  try {
    return fs.readFileSync(MODE_FILE, "utf8").trim();
  } catch {
    return "gemini_retry";
  }
}

function readBody(req) {
  return new Promise((resolve) => {
    let body = "";
    req.on("data", (chunk) => (body += chunk));
    req.on("end", () => {
      try {
        resolve(JSON.parse(body));
      } catch {
        resolve({});
      }
    });
  });
}

function send(res, status, payload) {
  const text = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Content-Length": Buffer.byteLength(text),
  });
  res.end(text);
}

function geminiReply(text) {
  return {
    candidates: [{ content: { parts: [{ text }] }, finishReason: "STOP" }],
  };
}

function groqReply(text) {
  return { choices: [{ message: { role: "assistant", content: text } }] };
}

const server = http.createServer(async (req, res) => {
  const body = await readBody(req);
  const currentMode = mode();
  const isGemini = req.url?.includes(":generateContent");
  const retry = isGemini
    ? (body.contents?.length ?? 0) > 1
    : (body.messages?.length ?? 0) > 2;

  fs.appendFileSync(
    LOG_FILE,
    `${new Date().toISOString()} mode=${currentMode} provider=${
      isGemini ? "gemini" : "groq"
    } retry=${retry} path=${req.url}\n`,
  );

  if (isGemini) {
    if (currentMode === "fallback") {
      return send(res, 500, { error: { message: "mock Gemini outage" } });
    }
    if (currentMode === "both_fail") {
      return send(res, 503, { error: { message: "mock Gemini outage" } });
    }
    if (currentMode === "gemini_retry") {
      return send(res, 200, geminiReply(retry ? JSON.stringify(highBill) : invalidJson));
    }
    if (currentMode === "gemini_correct") {
      return send(res, 200, geminiReply(JSON.stringify(correctBill)));
    }
    if (currentMode === "fallback_retry") {
      return send(res, 500, { error: { message: "mock Gemini outage" } });
    }
    if (currentMode === "low_then_groq" || currentMode === "both_low" || currentMode === "retry_fail") {
      if (currentMode === "retry_fail") {
        return send(res, 200, geminiReply(invalidJson));
      }
      return send(res, 200, geminiReply(JSON.stringify(lowBill)));
    }
    return send(res, 200, geminiReply(JSON.stringify(highBill)));
  }

  // Groq
  if (currentMode === "fallback") {
    return send(res, 200, groqReply(JSON.stringify(highBill)));
  }
  if (currentMode === "fallback_retry") {
    return send(res, 200, groqReply(retry ? JSON.stringify(highBill) : invalidJson));
  }
  if (currentMode === "low_then_groq") {
    return send(res, 200, groqReply(JSON.stringify(highBill)));
  }
  if (currentMode === "both_low") {
    return send(res, 200, groqReply(JSON.stringify(lowBill)));
  }
  if (currentMode === "retry_fail") {
    return send(res, 200, groqReply(JSON.stringify(highBill)));
  }
  if (currentMode === "both_fail") {
    return send(res, 500, { error: { message: "mock Groq outage" } });
  }
  return send(res, 200, groqReply(JSON.stringify(highBill)));
});

server.listen(PORT, "127.0.0.1", () => {
  fs.writeFileSync(LOG_FILE, "");
  console.log(`mock AI listening on ${PORT}`);
});
