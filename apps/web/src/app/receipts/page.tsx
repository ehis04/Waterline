"use client";

import { useState } from "react";
import { ReceiptChip } from "@/components/ReceiptChip";

interface ReceiptIntegrity {
  canonicalisation?: string;
  hash_alg?: string;
  receipt_sha256?: string;
  signature?: string | null;
}

interface ReceiptDocument {
  schema_version?: string;
  run_id?: string;
  run_type?: string;
  statement_type?: string;
  integrity?: ReceiptIntegrity;
  [key: string]: unknown;
}

interface VerificationResult {
  status: "valid" | "tampered" | "error";
  reason: string;
  recordedHash: string;
  computedHash: string;
  source: "api" | "client-webcrypto";
}

function canonicalStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalStringify(item)).join(",")}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys
    .map((k) => `${JSON.stringify(k)}:${canonicalStringify(obj[k])}`)
    .join(",")}}`;
}

function utf8Bytes(message: string): Uint8Array {
  if (typeof TextEncoder !== "undefined") {
    return new TextEncoder().encode(message);
  }
  const encoded = unescape(encodeURIComponent(message));
  const bytes = new Uint8Array(encoded.length);
  for (let i = 0; i < encoded.length; i++) {
    bytes[i] = encoded.charCodeAt(i);
  }
  return bytes;
}

// Pure-JS SHA-256 fallback for environments without WebCrypto (e.g. JSDOM)
function sha256Fallback(message: string): string {
  const bytes = utf8Bytes(message);
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1,
    0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
    0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
    0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
    0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
    0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
    0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
    0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
    0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  const H = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c,
    0x1f83d9ab, 0x5be0cd19,
  ]);

  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);

  const w = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

  for (let i = 0; i < paddedLen; i += 64) {
    for (let t = 0; t < 16; t++) {
      w[t] = view.getUint32(i + t * 4, false);
    }
    for (let t = 16; t < 64; t++) {
      const s0 = rotr(w[t - 15], 7) ^ rotr(w[t - 15], 18) ^ (w[t - 15] >>> 3);
      const s1 = rotr(w[t - 2], 17) ^ rotr(w[t - 2], 19) ^ (w[t - 2] >>> 10);
      w[t] = (w[t - 16] + s0 + w[t - 7] + s1) >>> 0;
    }

    let [a, b, c, d, e, f, g, h] = H;
    for (let t = 0; t < 64; t++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[t] + w[t]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    H[0] = (H[0] + a) >>> 0;
    H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0;
    H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0;
    H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0;
    H[7] = (H[7] + h) >>> 0;
  }

  return Array.from(H)
    .map((val) => val.toString(16).padStart(8, "0"))
    .join("");
}

async function sha256Hex(message: string): Promise<string> {
  if (typeof globalThis !== "undefined" && globalThis.crypto?.subtle) {
    const data = utf8Bytes(message);
    const digest = await globalThis.crypto.subtle.digest(
      "SHA-256",
      data.buffer as ArrayBuffer
    );
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  return sha256Fallback(message);
}

const SAMPLE_RECEIPT_BASE: ReceiptDocument = {
  schema_version: "2.0",
  run_id: "run_demo_20261125_001",
  run_type: "breaking_point",
  statement_type: "scenario",
  created_at: "2026-11-25T12:00:00Z",
  as_of: "2026-11-25T12:00:00Z",
  knowledge_time: "2026-11-25T12:00:00Z",
  mode: "synthetic_demo",
  base_currency: "EUR",
  portfolio_snapshot: {
    id: "snap_demo_01",
    content_sha256: "3fa9b1c70e28",
  },
  inputs: [],
  dag: {
    root: "node_bp_01",
    nodes: [
      {
        id: "node_bp_01",
        fn: "risk_core.breaking_point.solve_breaking_point",
        version: "1.0.0",
        inputs: [],
      },
    ],
  },
  environment: {
    risk_core: "0.1.0",
    python: "3.12",
    numpy: "2.0",
    lockfile_sha256: "deterministic_dev_lock",
  },
  seed: 42,
  result: {
    narrative: "unconstrained",
    loss_threshold: 0.15,
    d_star: 0.874,
    gaussian_tail_probability: 0.191,
  },
  coverage: {
    priced_weight: 1.0,
  },
  warnings: [],
  parent_run_id: null,
  replay_level: "L3",
  integrity: {
    canonicalisation: "RFC8785",
    hash_alg: "SHA-256",
    receipt_sha256: "",
    signature: null,
  },
};

function buildSealedSample(tampered = false): ReceiptDocument {
  const clone: ReceiptDocument = JSON.parse(
    JSON.stringify(SAMPLE_RECEIPT_BASE)
  );
  const preSeal = JSON.parse(JSON.stringify(clone)) as ReceiptDocument;
  if (preSeal.integrity) {
    preSeal.integrity.receipt_sha256 = "";
    preSeal.integrity.signature = null;
  }
  const digest = sha256Fallback(canonicalStringify(preSeal));
  clone.integrity = {
    canonicalisation: "RFC8785",
    hash_alg: "SHA-256",
    receipt_sha256: digest,
    signature: null,
  };
  if (tampered) {
    clone.result = {
      ...(clone.result as Record<string, unknown>),
      d_star: 2.5,
    };
  }
  return clone;
}

export default function ReceiptsPage() {
  const [payloadText, setPayloadText] = useState<string>(() =>
    JSON.stringify(buildSealedSample(false), null, 2)
  );
  const [verification, setVerification] = useState<VerificationResult | null>(
    null
  );
  const [verifying, setVerifying] = useState(false);

  const handleLoadSample = (tampered: boolean) => {
    const sample = buildSealedSample(tampered);
    setPayloadText(JSON.stringify(sample, null, 2));
    setVerification(null);
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifying(true);

    let parsed: ReceiptDocument;
    try {
      parsed = JSON.parse(payloadText) as ReceiptDocument;
    } catch {
      setVerification({
        status: "error",
        reason: "Invalid JSON payload. Paste a valid Receipt v2.0 JSON object.",
        recordedHash: "",
        computedHash: "",
        source: "client-webcrypto",
      });
      setVerifying(false);
      return;
    }

    const recordedHash = parsed.integrity?.receipt_sha256 ?? "";
    const verifyCopy: ReceiptDocument = JSON.parse(JSON.stringify(parsed));
    if (!verifyCopy.integrity) {
      verifyCopy.integrity = {};
    }
    verifyCopy.integrity.receipt_sha256 = "";
    verifyCopy.integrity.signature = null;
    const computedHash = await sha256Hex(canonicalStringify(verifyCopy));

    try {
      const res = await fetch("/v1/receipts/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ receipt: parsed }),
      });
      if (res.ok) {
        const data = await res.json();
        setVerification({
          status: data.valid ? "valid" : "tampered",
          reason:
            data.reason ||
            (data.valid
              ? "RFC 8785 canonical SHA-256 matches recorded receipt_sha256."
              : "Hash mismatch detected by verification service."),
          recordedHash,
          computedHash,
          source: "api",
        });
        setVerifying(false);
        return;
      }
    } catch {
      // Fallback to client-side verification when API is offline
    }

    if (!recordedHash) {
      setVerification({
        status: "tampered",
        reason: "Missing integrity.receipt_sha256 field.",
        recordedHash: "",
        computedHash,
        source: "client-webcrypto",
      });
    } else if (computedHash === recordedHash) {
      setVerification({
        status: "valid",
        reason:
          "RFC 8785 canonical SHA-256 matches recorded integrity.receipt_sha256.",
        recordedHash,
        computedHash,
        source: "client-webcrypto",
      });
    } else {
      setVerification({
        status: "tampered",
        reason:
          "Hash mismatch: payload content does not match recorded integrity.receipt_sha256.",
        recordedHash,
        computedHash,
        source: "client-webcrypto",
      });
    }
    setVerifying(false);
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-50">
              Receipt Verifier
            </h1>
            {verification?.recordedHash && (
              <ReceiptChip hash={verification.recordedHash} />
            )}
          </div>
          <p className="max-w-2xl text-sm text-slate-400">
            Paste or load a Waterline Receipt v2.0 JSON document to verify its
            RFC 8785 canonical SHA-256 integrity hash.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => handleLoadSample(false)}
            className="rounded-md border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-emerald-400 transition-colors hover:border-emerald-500/50 hover:bg-slate-800/80"
          >
            Load Sample Receipt
          </button>
          <button
            type="button"
            onClick={() => handleLoadSample(true)}
            className="rounded-md border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-rose-400 transition-colors hover:border-rose-500/50 hover:bg-slate-800/80"
          >
            Load Tampered Sample
          </button>
        </div>
      </div>

      {/* Verifier Form */}
      <form
        onSubmit={handleVerify}
        aria-label="Receipt verification form"
        className="space-y-4 rounded-lg border border-slate-800 bg-slate-800/30 p-5"
      >
        <div className="space-y-2">
          <label
            htmlFor="receipt-json-input"
            className="block text-sm font-medium text-slate-200"
          >
            Receipt v2.0 JSON Payload
          </label>
          <textarea
            id="receipt-json-input"
            rows={14}
            value={payloadText}
            onChange={(e) => setPayloadText(e.target.value)}
            spellCheck={false}
            className="w-full rounded-md border border-slate-700 bg-slate-900 p-3 font-mono text-xs text-slate-200 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
          />
        </div>

        <div className="flex items-center justify-between gap-4">
          <span className="text-xs text-slate-400">
            Canonicalization: <span className="font-mono">RFC8785</span> · Hash:{" "}
            <span className="font-mono">SHA-256</span>
          </span>
          <button
            type="submit"
            disabled={verifying}
            className="rounded-md bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 transition-colors hover:bg-emerald-400 disabled:opacity-50"
          >
            {verifying ? "Verifying..." : "Verify Receipt"}
          </button>
        </div>
      </form>

      {/* Verification Result */}
      {verification && (
        <section
          aria-label="Verification result"
          role="status"
          className={`space-y-3 rounded-lg border p-5 ${
            verification.status === "valid"
              ? "border-emerald-500/40 bg-emerald-500/10"
              : verification.status === "tampered"
                ? "border-rose-500/40 bg-rose-500/10"
                : "border-amber-500/40 bg-amber-500/10"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span
                className={`rounded-full px-3 py-0.5 text-xs font-semibold uppercase tracking-wider ${
                  verification.status === "valid"
                    ? "bg-emerald-500/20 text-emerald-300"
                    : verification.status === "tampered"
                      ? "bg-rose-500/20 text-rose-300"
                      : "bg-amber-500/20 text-amber-300"
                }`}
              >
                {verification.status === "valid"
                  ? "Valid"
                  : verification.status === "tampered"
                    ? "Tampered"
                    : "Invalid JSON"}
              </span>
              <span className="font-mono text-xs text-slate-400">
                via {verification.source}
              </span>
            </div>

            {verification.recordedHash && (
              <ReceiptChip hash={verification.recordedHash} />
            )}
          </div>

          <p className="text-sm text-slate-200">{verification.reason}</p>

          {verification.computedHash && (
            <div className="grid gap-2 border-t border-slate-800/80 pt-3 font-mono text-xs sm:grid-cols-2">
              <div>
                <span className="block text-slate-400">Recorded SHA-256:</span>
                <span className="break-all text-slate-200">
                  {verification.recordedHash || "(none)"}
                </span>
              </div>
              <div>
                <span className="block text-slate-400">Computed SHA-256:</span>
                <span className="break-all text-slate-200">
                  {verification.computedHash}
                </span>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
