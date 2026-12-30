/**
 * Client-side caller for our server-only POST /api/ai/evaluate proxy.
 * Zero API keys ever touch the browser!
 */
import type {
  AiEvaluateRequestSpeaking,
  AiEvaluateRequestWriting,
  SpeakingEvaluationResult,
  WritingEvaluationResult,
} from './aiParser';

export interface AiCallResult<T> {
  ok: true;
  result: T;
}

export interface AiCallError {
  ok: false;
  code: string;
  message: string;
}

const EVALUATE_ENDPOINT = (() => {
  try {
    const custom = (import.meta.env as Record<string, string | undefined>).VITE_EVALUATE_API_URL?.trim();
    return custom || '/api/ai/evaluate';
  } catch {
    return '/api/ai/evaluate';
  }
})();

function formatEvalError(status: number, serverMessage?: string): string {
  if (serverMessage) return serverMessage;
  if (status === 405) {
    return 'Evaluation failed (HTTP 405). This static site host does not accept POST requests — run locally with the review server or connect a serverless endpoint.';
  }
  return `Evaluation failed (HTTP ${status}).`;
}

export async function evaluateWritingWithAi(
  payload: Omit<AiEvaluateRequestWriting, 'skill'>
): Promise<AiCallResult<WritingEvaluationResult> | AiCallError> {
  try {
    const res = await fetch(EVALUATE_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ skill: 'writing', ...payload }),
    });
    const json = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      result?: WritingEvaluationResult;
      error?: string;
      message?: string;
    };
    if (!res.ok || !json.ok || !json.result) {
      return {
        ok: false,
        code: json.error ?? `HTTP_${res.status}`,
        message: formatEvalError(res.status, json.message),
      };
    }
    return { ok: true, result: json.result };
  } catch (err) {
    return {
      ok: false,
      code: 'NETWORK_ERROR',
      message: err instanceof Error ? `Evaluation failed: ${err.message}` : 'Evaluation failed. Unable to reach the review server.',
    };
  }
}

export async function evaluateSpeakingWithAi(
  payload: Omit<AiEvaluateRequestSpeaking, 'skill'>
): Promise<AiCallResult<SpeakingEvaluationResult> | AiCallError> {
  try {
    const res = await fetch(EVALUATE_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ skill: 'speaking', ...payload }),
    });
    const json = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      result?: SpeakingEvaluationResult;
      error?: string;
      message?: string;
    };
    if (!res.ok || !json.ok || !json.result) {
      return {
        ok: false,
        code: json.error ?? `HTTP_${res.status}`,
        message: formatEvalError(res.status, json.message),
      };
    }
    return { ok: true, result: json.result };
  } catch (err) {
    return {
      ok: false,
      code: 'NETWORK_ERROR',
      message: err instanceof Error ? `Evaluation failed: ${err.message}` : 'Evaluation failed. Unable to reach the review server.',
    };
  }
}

/**
 * Converts an inline Task 1 <svg> chart element into a clean white-backed PNG data URL
 * capped at <= 1024px on its longest side so multimodal NVIDIA NIM Vision-Language
 * grading verifies actual bar heights, labels, and numbers with tiny payload size!
 */
export async function svgElementToPngDataUrl(svgEl: SVGSVGElement | null, maxSide = 1024): Promise<string | undefined> {
  if (!svgEl) return undefined;
  try {
    const clone = svgEl.cloneNode(true) as SVGSVGElement;
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    // Force crisp high-contrast ink for rasterization regardless of dark theme
    clone.querySelectorAll('text').forEach((t) => {
      if (t.getAttribute('fill') === 'currentColor') t.setAttribute('fill', '#111827');
    });
    clone.querySelectorAll('line').forEach((l) => {
      if (l.getAttribute('stroke') === 'currentColor') l.setAttribute('stroke', '#94a3b8');
    });
    const vb = svgEl.viewBox.baseVal;
    const rawW = vb && vb.width ? vb.width : svgEl.clientWidth || 840;
    const rawH = vb && vb.height ? vb.height : svgEl.clientHeight || 380;
    const scale = Math.min(2, maxSide / Math.max(rawW, rawH));
    const width = Math.max(1, Math.round(rawW * scale));
    const height = Math.max(1, Math.round(rawH * scale));
    clone.setAttribute('width', String(width));
    clone.setAttribute('height', String(height));

    const xml = new XMLSerializer().serializeToString(clone);
    const svgBlob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);

    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('SVG rasterize failed'));
      i.src = url;
    });
    URL.revokeObjectURL(url);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL('image/png');
  } catch {
    return undefined;
  }
}

/** Scales an HTMLImageElement (Task 1 chart/diagram) into a <=1024px JPEG/PNG base64 data URL. */
export async function imageUrlToDataUrl(imageUrl: string, maxSide = 1024): Promise<string | undefined> {
  if (!imageUrl) return undefined;
  if (imageUrl.startsWith('data:image/')) return imageUrl;
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.crossOrigin = 'anonymous';
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('Image load failed'));
      i.src = imageUrl;
    });
    const ratio = Math.min(1, maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * ratio));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * ratio));
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.85);
  } catch {
    return undefined;
  }
}
